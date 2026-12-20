import { scheduled } from "../tutors/availability";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash } from "node:crypto";
import { BookingStatus, LessonStatus, PaymentEventType, PaymentStatus, RefundStatus, RoleName, TutorProfileStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CreateBookingDto } from "./dto/create-booking.dto";
import { scheduleConflict } from "../dashboard/group-courses.service";

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(student: AuthenticatedUser, dto: CreateBookingDto) {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const durationMinutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
    if (startsAt <= new Date()) throw new BadRequestException("Lesson must start in the future");
    if (durationMinutes < 30 || durationMinutes > 180 || !Number.isInteger(durationMinutes)) {
      throw new BadRequestException("Lesson duration must be between 30 and 180 whole minutes");
    }
    if (student.id === dto.tutorId) throw new BadRequestException("Student and tutor must be different users");

    const tutor = await this.prisma.tutorProfile.findFirst({
      where: { userId: dto.tutorId, user: { status: "ACTIVE" } },
      include: { availabilityRules: true, availabilityExceptions: { where: { startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } } },
    });
    if (!tutor || tutor.status !== TutorProfileStatus.APPROVED) throw new NotFoundException("Approved tutor not found");

    if (!scheduled(tutor, startsAt, endsAt)) throw new BadRequestException("الموعد خارج أوقات عمل المعلّم");

    const priceMinor = Math.round((tutor.hourlyRateMinor * durationMinutes) / 60);
    const commissionBasisPoints = 1500;
    const platformFeeMinor = Math.round((priceMinor * commissionBasisPoints) / 10_000);
    const tutorEarningsMinor = priceMinor - platformFeeMinor;
    const baseKey = `mock-${createHash("sha256")
      .update(`${student.id}:${dto.tutorId}:${dto.type}:${startsAt.toISOString()}:${endsAt.toISOString()}`)
      .digest("hex")}`;

    // Serializable transactions may abort on unrelated concurrent writes (40001/P2034); retry those a few times.
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.createInTransaction(student, dto, { startsAt, endsAt, priceMinor, commissionBasisPoints, platformFeeMinor, tutorEarningsMinor, currency: tutor.currency, baseKey });
      } catch (error) {
        const message = String(error);
        const prismaCode = typeof error === "object" && error !== null && "code" in error ? (error as { code?: unknown }).code : undefined;
        if (message.includes("no_active_overlap") || message.includes("exclusion constraint")) {
          throw new ConflictException("This time overlaps an active booking for the tutor or student");
        }
        if (prismaCode === "P2002" && message.includes("idempotencyKey")) {
          throw new ConflictException("An identical booking request is already being processed");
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
    quote: { startsAt: Date; endsAt: Date; priceMinor: number; commissionBasisPoints: number; platformFeeMinor: number; tutorEarningsMinor: number; currency: string; baseKey: string },
  ) {
    const { startsAt, endsAt, priceMinor, commissionBasisPoints, platformFeeMinor, tutorEarningsMinor, currency, baseKey } = quote;
    return this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM \`User\` WHERE id IN (${student.id}, ${dto.tutorId}) ORDER BY id FOR UPDATE`;
        // A replay of the same request returns the still-active booking. Once that booking is cancelled or
        // expired, the same request may book the slot again under a new attempt-suffixed key. The lookup uses
        // the indexed booking columns (not a LIKE scan of Payment) to keep serializable predicate locks narrow.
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
        if (active) return tx.booking.findUniqueOrThrow({ where: { id: active.id }, include: this.bookingInclude });
        const idempotencyKey = previous.length ? `${baseKey}-${previous.length}` : baseKey;
        // Check both group and private lessons under the participant locks.
        if (await scheduleConflict(tx, { tutorId: dto.tutorId, studentId: student.id }, [{ startsAt, endsAt }])) {
          throw new ConflictException("This time overlaps an active booking for the tutor or student");
        }

        const booking = await tx.booking.create({
          data: {
            studentId: student.id,
            tutorId: dto.tutorId,
            courseId: dto.courseId,
            type: dto.type,
            status: BookingStatus.PENDING_PAYMENT,
            startsAt,
            endsAt,
            timeZone: "Africa/Cairo",
            priceMinor,
            currency: currency,
            commissionBasisPoints,
            platformFeeMinor,
            tutorEarningsMinor,
            paymentHoldExpiresAt: new Date(Date.now() + 10 * 60_000),
          },
        });
        const payment = await tx.payment.create({
          data: {
            bookingId: booking.id,
            provider: "DEVELOPMENT_MOCK",
            providerReference: `mock_${booking.id}`,
            status: PaymentStatus.CAPTURED,
            amountMinor: priceMinor,
            currency: currency,
            idempotencyKey,
            authorizedAt: new Date(),
            capturedAt: new Date(),
          },
        });
        await tx.paymentEvent.create({
          data: {
            paymentId: payment.id,
            type: PaymentEventType.CAPTURED,
            providerEventId: `mock_event_${booking.id}`,
            payload: { developmentStub: true },
            occurredAt: new Date(),
          },
        });
        await tx.lessonSession.create({ data: { bookingId: booking.id, status: LessonStatus.SCHEDULED } });
        return tx.booking.update({
          where: { id: booking.id },
          data: { status: BookingStatus.CONFIRMED, paymentHoldExpiresAt: null },
          include: this.bookingInclude,
        });
      }, { isolationLevel: "Serializable" });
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
      const booking = await tx.booking.findUnique({ where: { id }, include: { payments: true } });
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

      // Development mock: a cancelled lesson that has not started is refunded in full.
      for (const payment of booking.payments.filter((row) => row.status === PaymentStatus.CAPTURED)) {
        const refund = await tx.refund.create({
          data: {
            paymentId: payment.id,
            providerReference: `mock_refund_${payment.id}`,
            status: RefundStatus.COMPLETED,
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            reason: `Booking cancelled by ${cancelledBy}`,
            completedAt: now,
          },
        });
        await tx.payment.update({ where: { id: payment.id }, data: { status: PaymentStatus.REFUNDED } });
        await tx.paymentEvent.create({
          data: {
            paymentId: payment.id,
            type: PaymentEventType.REFUND_COMPLETED,
            providerEventId: `mock_refund_event_${refund.id}`,
            payload: { developmentStub: true, refundId: refund.id },
            occurredAt: now,
          },
        });
      }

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
    payments: { select: { id: true, status: true, provider: true } },
  } as const;
}

