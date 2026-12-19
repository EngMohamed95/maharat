import { Injectable } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ApplicationStatus, BookingStatus, RoleName, TutorProfileStatus, UserStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";

const ACTIVE = [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED];
const EARNING = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];

function minutesBetween(startsAt: Date, endsAt: Date) {
  return Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000);
}

/** Lessons are scheduled in Cairo time, so "today" and "this month" are Cairo calendar boundaries. */
const BUSINESS_TIME_ZONE = "Africa/Cairo";

function zonedParts(date: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "numeric", day: "numeric" })
      .formatToParts(date)
      .map((part) => [part.type, Number(part.value)]),
  );
  return { year: parts.year, month: parts.month, day: parts.day };
}

/** UTC instant of local midnight on the given Cairo calendar date (month may overflow, e.g. 13 → next January). */
function zonedMidnight(year: number, month: number, day: number) {
  const guess = new Date(Date.UTC(year, month - 1, day));
  const offsetName = new Intl.DateTimeFormat("en-US", { timeZone: BUSINESS_TIME_ZONE, timeZoneName: "longOffset" })
    .formatToParts(guess)
    .find((part) => part.type === "timeZoneName")?.value;
  const match = offsetName?.match(/GMT([+-])(\d{2}):(\d{2})/);
  const offsetMinutes = match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
  return new Date(guess.getTime() - offsetMinutes * 60_000);
}

function dayRange(now: Date) {
  const { year, month, day } = zonedParts(now);
  return { start: zonedMidnight(year, month, day), end: zonedMidnight(year, month, day + 1) };
}

function monthRange(now: Date) {
  const { year, month } = zonedParts(now);
  return { start: zonedMidnight(year, month, 1), end: zonedMidnight(year, month + 1, 1) };
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  summary(user: AuthenticatedUser, view?:string) {
    if(view==="STUDENT" && user.roles.includes(RoleName.STUDENT)) return this.student(user);
    if (user.roles.includes(RoleName.ADMIN)) return this.admin(user);
    if (user.roles.includes(RoleName.TUTOR)) return this.tutor(user);
    return this.student(user);
  }

  private profile(user: AuthenticatedUser) {
    return { id: user.id, displayName: user.displayName, email: user.email, roles: user.roles };
  }

  private async student(user: AuthenticatedUser) {
    const now = new Date();
    const [upcoming, completed, tutors, spent] = await Promise.all([
      this.prisma.booking.findMany({
        where: { studentId: user.id, status: { in: ACTIVE }, startsAt: { gt: now } },
        select: { id:true, startsAt: true, endsAt: true, tutor: { select: { displayName: true } } },
        orderBy: { startsAt: "asc" },
      }),
      this.prisma.booking.findMany({
        where: { studentId: user.id, status: BookingStatus.COMPLETED },
        select: { startsAt: true, endsAt: true },
      }),
      this.prisma.booking.findMany({
        where: { studentId: user.id, status: { in: EARNING } },
        distinct: ["tutorId"],
        select: { tutorId: true },
      }),
      this.prisma.booking.groupBy({
        by: ["currency"],
        where: { studentId: user.id, status: { in: EARNING } },
        _sum: { priceMinor: true },
      }),
    ]);
    const next = upcoming[0];
    return {
      role: RoleName.STUDENT,
      user: this.profile(user),
      stats: {
        upcomingLessons: upcoming.length,
        nextLesson: next ? { id:next.id, startsAt: next.startsAt, tutorName: next.tutor.displayName } : null,
        completedLessons: completed.length,
        learningMinutes: completed.reduce((total, row) => total + minutesBetween(row.startsAt, row.endsAt), 0),
        distinctTutors: tutors.length,
        spent: spent.map((row) => ({ currency: row.currency, amountMinor: row._sum.priceMinor ?? 0 })),
      },
    };
  }

  private async tutor(user: AuthenticatedUser) {
    const now = new Date();
    const { start: dayStart, end: dayEnd } = dayRange(now);
    const month = monthRange(now);
    const [profile, today, upcomingCount, students, earnings] = await Promise.all([
      this.prisma.tutorProfile.findUnique({
        where: { userId: user.id },
        select: {
          status: true,
          headline: true,
          biography: true,
          hourlyRateMinor: true,
          currency: true,
          averageRating: true,
          reviewCount: true,
          _count: { select: { languages: true, availabilityRules: { where: { isActive: true } } } },
        },
      }),
      this.prisma.booking.findMany({
        where: { tutorId: user.id, status: { in: [...ACTIVE, BookingStatus.COMPLETED] }, startsAt: { gte: dayStart, lt: dayEnd } },
        select: { startsAt: true, endsAt: true },
      }),
      this.prisma.booking.count({ where: { tutorId: user.id, status: { in: ACTIVE }, startsAt: { gt: now } } }),
      this.prisma.booking.findMany({
        where: { tutorId: user.id, status: { in: EARNING } },
        distinct: ["studentId"],
        select: { studentId: true },
      }),
      this.prisma.booking.groupBy({
        by: ["currency"],
        where: { tutorId: user.id, status: { in: EARNING }, startsAt: { gte: month.start, lt: month.end } },
        _sum: { tutorEarningsMinor: true },
      }),
    ]);

    const checklist = profile
      ? [
          { key: "headline", done: profile.headline.trim().length >= 10 },
          { key: "biography", done: profile.biography.trim().length >= 50 },
          { key: "rate", done: profile.hourlyRateMinor > 0 },
          { key: "languages", done: profile._count.languages > 0 },
          { key: "availability", done: profile._count.availabilityRules > 0 },
          { key: "approved", done: profile.status === TutorProfileStatus.APPROVED },
        ]
      : [];
    const completeness = checklist.length ? Math.round((checklist.filter((item) => item.done).length / checklist.length) * 100) : 0;

    return {
      role: RoleName.TUTOR,
      user: this.profile(user),
      stats: {
        todayLessons: today.length,
        todayMinutes: today.reduce((total, row) => total + minutesBetween(row.startsAt, row.endsAt), 0),
        upcomingLessons: upcomingCount,
        activeStudents: students.length,
        averageRating: profile?.averageRating ? Number(profile.averageRating) : null,
        reviewCount: profile?.reviewCount ?? 0,
        monthEarnings: earnings.map((row) => ({ currency: row.currency, amountMinor: row._sum.tutorEarningsMinor ?? 0 })),
        profileStatus: profile?.status ?? null,
        currency: profile?.currency ?? null,
        profileCompleteness: completeness,
        profileChecklist: checklist,
      },
    };
  }

  private async admin(user: AuthenticatedUser) {
    const now = new Date();
    const { start: dayStart, end: dayEnd } = dayRange(now);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60_000);
    const [totalUsers, newUsers, activeTutors, pendingApplications, bookingsToday, completedCount, finishedCount, volume] = await Promise.all([
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.tutorProfile.count({ where: { status: TutorProfileStatus.APPROVED } }),
      this.prisma.tutorApplication.count({ where: { status: ApplicationStatus.SUBMITTED } }),
      this.prisma.booking.count({ where: { status: { in: [...ACTIVE, BookingStatus.COMPLETED] }, startsAt: { gte: dayStart, lt: dayEnd } } }),
      this.prisma.booking.count({ where: { status: BookingStatus.COMPLETED } }),
      this.prisma.booking.count({ where: { status: { in: [BookingStatus.COMPLETED, BookingStatus.CANCELLED] } } }),
      this.prisma.booking.groupBy({
        by: ["currency"],
        where: { status: { in: EARNING } },
        _sum: { priceMinor: true, platformFeeMinor: true },
      }),
    ]);
    return {
      role: RoleName.ADMIN,
      user: this.profile(user),
      stats: {
        totalUsers,
        newUsersThisWeek: newUsers,
        activeTutors,
        pendingApplications,
        bookingsToday,
        completionRate: finishedCount ? Math.round((completedCount / finishedCount) * 100) : null,
        grossVolume: volume.map((row) => ({
          currency: row.currency,
          amountMinor: row._sum.priceMinor ?? 0,
          platformFeeMinor: row._sum.platformFeeMinor ?? 0,
        })),
      },
    };
  }
}
