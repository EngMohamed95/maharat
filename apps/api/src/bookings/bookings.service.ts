import { scheduled } from "../tutors/availability";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, PreconditionFailedException } from "@nestjs/common";
import { BookingStatus, LessonStatus, RoleName, TutorProfileStatus } from "../generated/prisma/enums";
import type { Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { DEFAULT_TIME_ZONE } from "../common/regional";
import { CreateBookingDto } from "./dto/create-booking.dto";
import { scheduleConflict } from "../dashboard/group-courses.service";
import { PaymentsService } from "../platform/payments";
import { type Settings, SettingsService, subscribedNow } from "../platform/settings";
import { recordEarnings } from "../platform/wallet";

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly payments: PaymentsService,
  ) {}

  async create(student: AuthenticatedUser, dto: CreateBookingDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const durationMinutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
    if (startsAt <= new Date()) throw new BadRequestException("Lesson must start in the future");
    if (durationMinutes < 30 || durationMinutes > 180 || !Number.isInteger(durationMinutes)) {
      throw new BadRequestException("Lesson duration must be between 30 and 180 whole minutes");
    }
    if (student.id === dto.tutorId) throw new BadRequestException("Student and tutor must be different users");

    const rules = await this.settings.get();
    const tutor = await this.prisma.tutorProfile.findFirst({
      where: { userId: dto.tutorId, user: { status: "ACTIVE", ...(rules.subscriptionRequired ? subscribedNow() : {}) } },
      include: { availabilityRules: true, availabilityExceptions: { where: { startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } } },
    });
    if (!tutor || tutor.status !== TutorProfileStatus.APPROVED) throw new NotFoundException("Approved tutor not found");

    if (!scheduled(tutor, startsAt, endsAt)) throw new BadRequestException("الموعد خارج أوقات عمل المعلّم");

    // Serializable transactions may abort on unrelated concurrent writes (40001/P2034); retry those a few times.
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.createInTransaction(student, dto, { startsAt, endsAt, currency: tutor.currency, hourlyRateMinor: tutor.hourlyRateMinor, minutes: durationMinutes, rules });
      } catch (error) {
        const message = String(error);
        const prismaCode = typeof error === "object" && error !== null && "code" in error ? (error as { code?: unknown }).code : undefined;
        if (message.includes("no_active_overlap") || message.includes("exclusion constraint")) {
          throw new ConflictException("This time overlaps an active booking for the tutor or student");
        }
        if (prismaCode === "P2034" || message.includes("write conflict") || message.includes("could not serialize")) {
          if (attempt < 3) continue;
          throw new ConflictException("The booking could not be completed because of concurrent activity; please try again");
        }
        throw error;
      }
    }
  }

  private createInTransaction(
    student: AuthenticatedUser,
    dto: CreateBookingDto,
    quote: { startsAt: Date; endsAt: Date; currency: string; hourlyRateMinor: number; minutes: number; rules: Settings },
  ) {
    const { startsAt, endsAt, rules } = quote;
    return this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM \`User\` WHERE id IN (${student.id}, ${dto.tutorId}) ORDER BY id FOR UPDATE`;
        // The participant locks serialize duplicate requests.
        if (dto.courseId) {
          // Only one-to-one (PRIVATE) courses take individual bookings; group courses use enrolment.
          const course = await tx.course.findFirst({where:{id:dto.courseId,tutorId:dto.tutorId,kind:"PRIVATE"},select:{id:true}});
          if (!course) throw new BadRequestException("Invalid course for tutor");
        }
        const previous = await tx.booking.findMany({
          where: { studentId: student.id, tutorId: dto.tutorId, startsAt, endsAt, type: dto.type },
          select: { id: true, status: true, courseId:true },
        });
        const active = previous.find((row) => row.status === BookingStatus.PENDING_PAYMENT || row.status === BookingStatus.CONFIRMED);
        if (active && active.courseId !== (dto.courseId ?? null)) throw new ConflictException("Time already reserved");
        if (active) return this.withCheckout(tx, active.id);
        // Check both group and private lessons under the participant locks.
        if (await scheduleConflict(tx, { tutorId: dto.tutorId, studentId: student.id }, [{ startsAt, endsAt }])) {
          throw new ConflictException("This time overlaps an active booking for the tutor or student");
        }

        const price = await this.price(tx, student.id, dto, quote);
        if (dto.expectedPriceMinor !== undefined && dto.expectedPriceMinor !== price.priceMinor) {
          throw new PreconditionFailedException("The tutor changed the lesson price");
        }
        const commissionBasisPoints = price.commissionBasisPoints ?? rules.commissionPercent * 100;
        const platformFeeMinor = Math.round((price.priceMinor * commissionBasisPoints) / 10_000);
        const mustPay = price.priceMinor > 0 && !price.studentPackageId;
        const profile = await tx.studentProfile.findUnique({ where: { userId: student.id }, select: { timeZone: true } });
        const booking = await tx.booking.create({
          data: {
            studentId: student.id,
            tutorId: dto.tutorId,
            courseId: dto.courseId,
            type: dto.type,
            status: mustPay ? BookingStatus.PENDING_PAYMENT : BookingStatus.CONFIRMED,
            paymentHoldExpiresAt: mustPay ? new Date(Date.now() + rules.holdMinutes * 60_000) : null,
            studentPackageId: price.studentPackageId,
            startsAt,
            endsAt,
            timeZone: profile?.timeZone ?? DEFAULT_TIME_ZONE,
            priceMinor: price.priceMinor,
            currency: price.currency,
            commissionBasisPoints,
            platformFeeMinor,
            tutorEarningsMinor: price.priceMinor - platformFeeMinor,
          },
        });
        if (mustPay) {
          await this.payments.createCheckout(tx, {
            userId: student.id, purpose: "BOOKING", targetId: booking.id, listMinor: price.priceMinor, currency: price.currency,
            minutes: rules.holdMinutes, coupon: dto.coupon, description: dto.type === "TRIAL" ? "Trial lesson" : `Lesson, ${quote.minutes} min`,
          });
        } else {
          await tx.lessonSession.create({ data: { bookingId: booking.id, status: LessonStatus.SCHEDULED } });
        }
        return this.withCheckout(tx, booking.id);
      }, { isolationLevel: "Serializable", timeout: 15_000 });
  }

  /** The booking, plus the payment the student still has to complete (if any). */
  private async withCheckout(tx: Prisma.TransactionClient, id: string) {
    const booking = await tx.booking.findUniqueOrThrow({ where: { id }, include: this.bookingInclude });
    if (booking.status !== BookingStatus.PENDING_PAYMENT) return booking;
    const checkout = await tx.checkout.findFirst({ where: { purpose: "BOOKING", targetId: id, status: "PENDING" }, select: { id: true } });
    return { ...booking, checkoutId: checkout?.id ?? null };
  }

  /** Called under the participant locks, so trial limits and package balances cannot be raced. */
  private async price(
    tx: Prisma.TransactionClient, studentId: string, dto: CreateBookingDto,
    quote: { currency: string; hourlyRateMinor: number; minutes: number; rules: Settings },
  ): Promise<{ priceMinor: number; currency: string; commissionBasisPoints?: number; studentPackageId?: string }> {
    const { rules, minutes, currency } = quote;
    if (dto.studentPackageId) {
      const pack = await tx.studentPackage.findFirst({ where: { id: dto.studentPackageId, studentId, tutorId: dto.tutorId, status: "ACTIVE" } });
      if (!pack || dto.type === "TRIAL") throw new BadRequestException("This package cannot be used here");
      if (pack.minutes !== minutes) throw new BadRequestException(`This package is for ${pack.minutes}-minute lessons`);
      const used = await tx.studentPackage.updateMany({ where: { id: pack.id, lessonsLeft: { gt: 0 } }, data: { lessonsLeft: { decrement: 1 } } });
      if (!used.count) throw new ConflictException("No lessons are left in this package");
      return {
        priceMinor: Math.floor(pack.priceMinor / pack.lessonsTotal), currency: pack.currency,
        commissionBasisPoints: pack.commissionBasisPoints, studentPackageId: pack.id,
      };
    }
    // The site stays free of charge until an admin turns payments on.
    if (!rules.paymentsEnabled) return { priceMinor: 0, currency, commissionBasisPoints: 0 };
    if (dto.type !== "TRIAL") return { priceMinor: Math.round((quote.hourlyRateMinor * minutes) / 60), currency };
    const offer = await tx.tutorOffer.findUnique({ where: { tutorId: dto.tutorId } });
    if (!offer?.trialEnabled) throw new BadRequestException("This tutor does not offer trial lessons");
    if (minutes !== Math.min(offer.trialMinutes, rules.trialMaxMinutes)) throw new BadRequestException("Wrong trial lesson length");
    const taken = await tx.booking.findMany({
      where: { studentId, type: "TRIAL", status: { in: ["PENDING_PAYMENT", "CONFIRMED", "COMPLETED"] } }, select: { tutorId: true },
    });
    if (taken.some((row) => row.tutorId === dto.tutorId)) throw new ConflictException({ message: "You already had a trial lesson with this tutor", code: "TRIAL_USED" });
    if (rules.trialsPerStudent && taken.length >= rules.trialsPerStudent) {
      throw new ConflictException({ message: "You have used all your trial lessons", code: "TRIAL_LIMIT" });
    }
    return { priceMinor: offer.trialPriceMinor, currency };
  }

  listFor(user: AuthenticatedUser, view?:string) {
    const where = user.roles.includes(RoleName.ADMIN)
      ? {}
      : user.roles.includes(RoleName.TUTOR) && !(view==="student" && user.roles.includes(RoleName.STUDENT))
        ? { tutorId: user.id }
        : { studentId: user.id };
    return this.prisma.booking.findMany({ where, include: this.bookingInclude, orderBy: { startsAt: "asc" } });
  }

  async cancel(user: AuthenticatedUser, id: string) {
    const isAdmin = user.roles.includes(RoleName.ADMIN);
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id } });
      if (!booking) throw new NotFoundException("Booking not found");
      const owns = booking.studentId === user.id || booking.tutorId === user.id || isAdmin;
      if (!owns) throw new ForbiddenException("You cannot modify this booking");
      if (!isAdmin && booking.startsAt <= new Date()) throw new ConflictException("Lessons that have already started cannot be cancelled");

      const now = new Date();
      const cancelledBy = isAdmin && booking.studentId !== user.id && booking.tutorId !== user.id ? "admin" : booking.studentId === user.id ? "student" : "tutor";
      // Compare-and-set so a concurrent complete/cancel cannot be overwritten by a stale read.
      const updated = await tx.booking.updateMany({
        where: { id, status: { in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED] } },
        data: { status: BookingStatus.CANCELLED, cancelledAt: now, cancellationReason: `Cancelled by ${cancelledBy}` },
      });
      if (updated.count !== 1) throw new ConflictException("Only active bookings can be cancelled");

      await tx.lessonSession.updateMany({ where: { bookingId: id, status: LessonStatus.SCHEDULED }, data: { status: LessonStatus.CANCELLED } });

      if (booking.studentPackageId) {
        await tx.studentPackage.update({ where: { id: booking.studentPackageId }, data: { lessonsLeft: { increment: 1 } } });
      } else {
        await this.payments.release(tx, "BOOKING", id, `Cancelled by ${cancelledBy}`);
      }
      // Cancelling gives the money back, which settles any open dispute in the student's favour.
      await tx.dispute.updateMany({
        where: { bookingId: id, status: "OPEN" },
        data: { status: "REFUNDED", resolution: `The lesson was cancelled by the ${cancelledBy}`, resolvedBy: user.id, resolvedAt: now },
      });
      await tx.auditLog.create({
        data: { actorId: user.id, action: "booking.cancelled", resourceType: "Booking", resourceId: id, metadata: { cancelledBy } },
      });
      return tx.booking.findUniqueOrThrow({ where: { id }, include: this.bookingInclude });
    });
  }

  async complete(user: AuthenticatedUser, id: string) {
    const isAdmin = user.roles.includes(RoleName.ADMIN);
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id } });
      if (!booking) throw new NotFoundException("Booking not found");
      if (booking.tutorId !== user.id && !isAdmin) throw new ForbiddenException("Only the lesson tutor can complete this booking");
      if (booking.endsAt > new Date()) throw new ConflictException("A lesson can be completed only after it ends");

      const now = new Date();
      const updated = await tx.booking.updateMany({
        where: { id, status: BookingStatus.CONFIRMED },
        data: { status: BookingStatus.COMPLETED },
      });
      if (updated.count !== 1) throw new ConflictException("Only confirmed bookings can be completed");

      await tx.lessonSession.upsert({
        where: { bookingId: id },
        update: { status: LessonStatus.COMPLETED, completedAt: now },
        create: { bookingId: id, status: LessonStatus.COMPLETED, startedAt: booking.startsAt, completedAt: now },
      });
      await recordEarnings(tx, booking);
      await tx.auditLog.create({
        data: { actorId: user.id, action: "booking.completed", resourceType: "Booking", resourceId: id },
      });
      return tx.booking.findUniqueOrThrow({ where: { id }, include: this.bookingInclude });
    });
  }

  private readonly bookingInclude = {
    course:{select:{id:true,title:true}},
    student: { select: { id: true, displayName: true } },
    tutor: { select: { id: true, displayName: true, tutorProfile: { select: { slug: true, headline: true } } } },
    lessonSession: true,
  } as const;
}

