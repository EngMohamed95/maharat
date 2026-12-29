import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Prisma } from "../generated/prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AccountMail, courseEmail } from "../mail/account-mail";
import { PrismaService } from "../prisma/prisma.service";

type Tx = Prisma.TransactionClient;
type Range = { startsAt: Date; endsAt: Date };


const LIVE_COURSE = ["OPEN", "STARTED"] as const;
const EXPIRED_REASON = "لم يكتمل العدد ولم يبدأ المعلّم الكورس قبل نهاية أول حصة";

const overlapping = (ranges: Range[]) => ranges.map((r) => ({ startsAt: { lt: r.endsAt }, endsAt: { gt: r.startsAt } }));

// Late entrants only need the remaining time, even for a session already in progress.
function conflictFilters(who: { tutorId?: string; studentId?: string }, ranges: Range[], ignoreCourseId?: string) {
  const now = new Date();
  const remaining = ranges.filter(r => r.endsAt > now)
    .map(r => ({ startsAt: r.startsAt < now ? now : r.startsAt, endsAt: r.endsAt }));
  if (!remaining.length) return null;
  const users = [who.tutorId, who.studentId].filter((id): id is string => !!id);
  if (!users.length) return null;
  const times = { OR: overlapping(remaining) };
  const booking: Prisma.BookingWhereInput = {
    cancelledAt: null,
    AND: [
      { OR: [{status:"CONFIRMED"}, {status:"PENDING_PAYMENT", paymentHoldExpiresAt:{gt:now}}] },
      { OR: [{studentId:{in:users}}, {tutorId:{in:users}}] },
      times,
    ],
  };
  const session: Prisma.CourseSessionWhereInput = {
    ...times,
    ...(ignoreCourseId ? {courseId:{not:ignoreCourseId}} : {}),
    course: {
      kind:"GROUP", status:{in:[...LIVE_COURSE]}, cancelledAt:null,
      OR: [
        {tutorId:{in:users}},
        {enrollments:{some:{studentId:{in:users},status:"ACTIVE",cancelledAt:null,refundedAt:null}}},
      ],
    },
  };
  return {booking,session};
}

/**
 * Whether any of the ranges overlaps the tutor's or the student's other commitments: active one-to-one bookings
 * and sessions of live group courses (taught by the tutor, or with an active seat for the student).
 */
export async function scheduleConflict(tx: Tx, who: { tutorId?: string; studentId?: string }, ranges: Range[], ignoreCourseId?: string) {
  const filters = conflictFilters(who,ranges,ignoreCourseId);
  if (!filters) return false;
  if (await tx.booking.findFirst({where:filters.booking,select:{id:true}})) return true;
  return !!await tx.courseSession.findFirst({where:filters.session,select:{id:true}});
}

export type GroupCourseInput = {
  title: string;
  description: string;
  capacity: number;
  startNow?: boolean;
  sessions: { startsAt: string; endsAt: string }[];
};

@Injectable()
export class GroupCoursesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GroupCoursesService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly db: PrismaService, private readonly mail: AccountMail) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.expireUnstarted(), 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Group courses still OPEN when their first session ends were never started: cancel them and refund every seat. */
  async expireUnstarted() {
    try {
      const due = await this.db.course.findMany({
        where: { kind: "GROUP", status: "OPEN", sessions: { some: { endsAt: { lte: new Date() } } } },
        select: { id: true },
      });
      for (const course of due) {
        await this.db.$transaction((tx) => this.cancelInTx(tx, course.id, null, EXPIRED_REASON))
          .catch((error) => this.logger.warn(`Could not expire group course ${course.id}: ${String(error)}`));
      }
    } catch (error) {
      this.logger.warn(`Expiring unstarted group courses failed: ${String(error)}`);
    }
  }

  async create(tutor: AuthenticatedUser, input: GroupCourseInput) {
    const now = Date.now();
    const sessions = input.sessions
      .map((s) => ({ startsAt: new Date(s.startsAt), endsAt: new Date(s.endsAt) }))
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    if (input.startNow) {
      if (sessions.length !== 1) throw new BadRequestException("Instant courses require one session");
      const duration = +sessions[0].endsAt - +sessions[0].startsAt;
      sessions[0] = { startsAt: new Date(now), endsAt: new Date(now + duration) };
    }
    for (const [index, s] of sessions.entries()) {
      const minutes = (s.endsAt.getTime() - s.startsAt.getTime()) / 60_000;
      if (!Number.isInteger(minutes) || minutes < 30 || minutes > 240) throw new BadRequestException("Each session must last 30 to 240 whole minutes");
      if (!input.startNow && s.startsAt.getTime() <= now) throw new BadRequestException("Sessions must start in the future");
      if (index && sessions[index - 1].endsAt > s.startsAt) throw new BadRequestException("Sessions must not overlap");
    }
    const profile = await this.db.tutorProfile.findUnique({ where: { userId: tutor.id }, select: { status: true, currency: true } });
    if (!profile || profile.status !== "APPROVED") throw new ForbiddenException("Only approved tutors can publish group courses");

    return this.db.$transaction(async (tx) => {
      // Serialise schedule changes per tutor so two concurrent publishes cannot both pass the conflict check.
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${tutor.id} FOR UPDATE`;
      if (await scheduleConflict(tx, { tutorId: tutor.id }, sessions)) {
        throw new ConflictException("A session overlaps one of your lessons or another group course");
      }
      const course = await tx.course.create({
        data: {
          tutorId: tutor.id,
          title: input.title,
          description: input.description,
          kind: "GROUP",
          capacity: input.capacity,
          priceMinor: 0,
          currency: profile.currency,
          sessions: { create: sessions },
        },
        select: { id: true, title: true },
      });
      await tx.auditLog.create({ data: { actorId: tutor.id, action: "course.group_created", resourceType: "Course", resourceId: course.id, metadata: { capacity: input.capacity, sessions: sessions.length } } });
      return course;
    });
  }

  async enroll(student: AuthenticatedUser, courseId: string, acceptOverlap = false) {
    await this.expireUnstarted();
    const result = await this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${student.id} FOR UPDATE`;
      const course = await this.lockGroupCourse(tx, courseId);
      if (course.tutorId === student.id) throw new BadRequestException("Tutors cannot enrol in their own course");
      if (course.status === "CANCELLED") throw new ConflictException("This course was cancelled");
      if (!course.sessions.length || course.sessions[0].endsAt <= new Date()) throw new ConflictException("Enrolment has closed");
      const tutorProfile = await tx.tutorProfile.findUnique({ where: { userId: course.tutorId }, select: { status: true, user: { select: { status: true } } } });
      if (tutorProfile?.status !== "APPROVED" || tutorProfile.user.status !== "ACTIVE") throw new NotFoundException("Course not available");

      const existing = await tx.courseEnrollment.findUnique({ where: { courseId_studentId: { courseId, studentId: student.id } } });
      if (existing?.status === "ACTIVE") throw new ConflictException("You are already enrolled in this course");
      const taken = await tx.courseEnrollment.count({ where: { courseId, status: "ACTIVE" } });
      if (taken >= course.capacity!) throw new ConflictException("This course is full");
      const filters = conflictFilters({studentId:student.id}, course.sessions, courseId);
      if (filters && !acceptOverlap) {
        const select = { startsAt:true, endsAt:true, course:{select:{title:true}} } as const;
        const lessons = await tx.booking.findMany({where:filters.booking, select, orderBy:{startsAt:"asc"}});
        const groups = await tx.courseSession.findMany({where:filters.session, select, orderBy:{startsAt:"asc"}});
        const conflicts = [
          ...lessons.map(row=>({kind:"lesson",title:row.course?.title,startsAt:row.startsAt,endsAt:row.endsAt})),
          ...groups.map(row=>({kind:"group",title:row.course.title,startsAt:row.startsAt,endsAt:row.endsAt})),
        ].sort((a,b)=>+a.startsAt-+b.startsAt);
        if (conflicts.length) throw new ConflictException({message:"A session overlaps one of your lessons or courses",conflicts});
      }

      const now = new Date();
      const seat = {
        status: "ACTIVE" as const,
        priceMinor: 0,
        currency: course.currency!,
        commissionBasisPoints: 0,
        platformFeeMinor: 0,
        tutorEarningsMinor: 0,
        // Legacy schema requires a unique reference and timestamp even for free seats.
        paymentReference: `free_course_${randomUUID()}`,
        paidAt: now,
        refundedAt: null,
        cancelledAt: null,
        cancellationReason: null,
      };
      const enrollment = existing
        ? await tx.courseEnrollment.update({ where: { id: existing.id }, data: seat })
        : await tx.courseEnrollment.create({ data: { ...seat, courseId, studentId: student.id } });

      // The group starts as soon as its last seat is taken.
      const full = taken + 1 >= course.capacity!;
      if (full && course.status === "OPEN") await tx.course.update({ where: { id: courseId }, data: { status: "STARTED", startedAt: now } });
      await tx.auditLog.create({ data: { actorId: student.id, action: "course.enrolled", resourceType: "Course", resourceId: courseId, metadata: { enrollmentId: enrollment.id, acceptOverlap, started: full || course.status === "STARTED" } } });
      await tx.auditLog.create({ data: courseEmail(student.id, courseId) });
      return { enrollmentId: enrollment.id, status: full ? "STARTED" : course.status, seatsTaken: taken + 1, capacity: course.capacity };
    });
    this.mail.wake();
    return result;
  }

  async withdraw(student: AuthenticatedUser, courseId: string) {
    return this.db.$transaction(async (tx) => {
      const course = await this.lockGroupCourse(tx, courseId);
      if (course.status !== "OPEN") throw new ConflictException("You can only withdraw before the course starts");
      const now = new Date();
      const seat = await tx.courseEnrollment.findUnique({ where: { courseId_studentId: { courseId, studentId: student.id } } });
      const updated = await tx.courseEnrollment.updateMany({
        where: { courseId, studentId: student.id, status: "ACTIVE" },
        data: { status: "CANCELLED", cancelledAt: now, refundedAt: seat?.priceMinor ? now : null, cancellationReason: "انسحب الطالب قبل بدء الكورس" },
      });
      if (updated.count !== 1) throw new NotFoundException("You are not enrolled in this course");
      await tx.auditLog.create({ data: { actorId: student.id, action: "course.withdrawn", resourceType: "Course", resourceId: courseId } });
      return { ok: true };
    });
  }

  async start(tutor: AuthenticatedUser, courseId: string) {
    const result = await this.db.$transaction(async (tx) => {
      const course = await this.lockGroupCourse(tx, courseId);
      if (course.tutorId !== tutor.id) throw new ForbiddenException("Only the course tutor can start it");
      if (course.status !== "OPEN") throw new ConflictException("Only an open course can be started");
      if (course.sessions[0].endsAt <= new Date()) throw new ConflictException("The first session has ended");
      const seats = await tx.courseEnrollment.findMany({ where: { courseId, status: "ACTIVE" }, select: { studentId: true } });
      if (!seats.length) throw new ConflictException("No students are enrolled yet");
      await tx.course.update({ where: { id: courseId }, data: { status: "STARTED", startedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: tutor.id, action: "course.started", resourceType: "Course", resourceId: courseId } });
      await tx.auditLog.createMany({ data: seats.map((seat) => courseEmail(seat.studentId, courseId, "started")) });
      return { ok: true };
    });
    this.mail.wake();
    return result;
  }

  async cancel(tutor: AuthenticatedUser, courseId: string) {
    return this.db.$transaction(async (tx) => {
      const course = await this.lockGroupCourse(tx, courseId);
      if (course.tutorId !== tutor.id) throw new ForbiddenException("Only the course tutor can cancel it");
      if ((course.status === "OPEN" ? course.sessions[0].endsAt : course.sessions[0].startsAt) <= new Date()) throw new ConflictException("A course cannot be cancelled after its first session begins");
      return this.cancelInTx(tx, courseId, tutor.id, "ألغى المعلّم الكورس");
    });
  }

  private async cancelInTx(tx: Tx, courseId: string, actorId: string | null, reason: string) {
    const now = new Date();
    const updated = await tx.course.updateMany({
      where: { id: courseId, kind: "GROUP", status: actorId ? { in: [...LIVE_COURSE] } : "OPEN" },
      data: { status: "CANCELLED", cancelledAt: now, cancellationReason: reason },
    });
    if (updated.count !== 1) throw new ConflictException("This course is already cancelled");
    await tx.courseEnrollment.updateMany({
      where: { courseId, status: "ACTIVE", priceMinor: 0 },
      data: { status: "CANCELLED", cancelledAt: now, cancellationReason: reason },
    });
    const refunded = await tx.courseEnrollment.updateMany({
      where: { courseId, status: "ACTIVE" },
      data: { status: "CANCELLED", cancelledAt: now, refundedAt: now, cancellationReason: reason },
    });
    await tx.auditLog.create({ data: { actorId, action: "course.cancelled", resourceType: "Course", resourceId: courseId, metadata: { reason, refundedSeats: refunded.count } } });
    return { ok: true, refundedSeats: refunded.count };
  }

  /** Locks the course row for the rest of the transaction, so seat counts and status changes are serialised. */
  private async lockGroupCourse(tx: Tx, courseId: string) {
    await tx.$queryRaw`SELECT id FROM \`Course\` WHERE id = ${courseId} FOR UPDATE`;
    const course = await tx.course.findUnique({ where: { id: courseId }, include: { sessions: { orderBy: { startsAt: "asc" } } } });
    if (!course || course.kind !== "GROUP") throw new NotFoundException("Group course not found");
    return course;
  }
}
