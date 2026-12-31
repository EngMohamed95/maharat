import { Injectable } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ApplicationStatus, BookingStatus, RoleName, TutorProfileStatus, UserStatus } from "../generated/prisma/enums";
import { DEFAULT_TIME_ZONE, localTime, startOfDay } from "../common/regional";
import { PrismaService } from "../prisma/prisma.service";

const ACTIVE = [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED];
const ATTENDED = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED];

function minutesBetween(startsAt: Date, endsAt: Date) {
  return Math.round((endsAt.getTime() - startsAt.getTime()) / 60_000);
}

/** "Today" follows the calendar of the given time zone. */
function dayRange(now: Date, zone: string) {
  const { day } = localTime(now, zone);
  return { start: startOfDay(day, zone), end: startOfDay(new Date(+day + 86400000), zone) };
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
    const [upcoming, completed, tutors] = await Promise.all([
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
        where: { studentId: user.id, status: { in: ATTENDED } },
        distinct: ["tutorId"],
        select: { tutorId: true },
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
      },
    };
  }

  private async tutor(user: AuthenticatedUser) {
    const now = new Date();
    const own = await this.prisma.tutorProfile.findUnique({ where: { userId: user.id }, select: { timeZone: true } });
    const { start: dayStart, end: dayEnd } = dayRange(now, own?.timeZone ?? DEFAULT_TIME_ZONE);
    const [profile, today, upcomingCount, students] = await Promise.all([
      this.prisma.tutorProfile.findUnique({
        where: { userId: user.id },
        select: {
          status: true,
          headline: true,
          biography: true,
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
        where: { tutorId: user.id, status: { in: ATTENDED } },
        distinct: ["studentId"],
        select: { studentId: true },
      }),
    ]);

    const checklist = profile
      ? [
          { key: "headline", done: profile.headline.trim().length >= 10 },
          { key: "biography", done: profile.biography.trim().length >= 50 },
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
        profileStatus: profile?.status ?? null,
        currency: profile?.currency ?? null,
        profileCompleteness: completeness,
        profileChecklist: checklist,
      },
    };
  }

  private async admin(user: AuthenticatedUser) {
    const now = new Date();
    const { start: dayStart, end: dayEnd } = dayRange(now, DEFAULT_TIME_ZONE);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60_000);
    const [totalUsers, newUsers, activeTutors, pendingApplications, bookingsToday, completedCount, finishedCount] = await Promise.all([
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      this.prisma.tutorProfile.count({ where: { status: TutorProfileStatus.APPROVED } }),
      this.prisma.tutorApplication.count({ where: { status: ApplicationStatus.SUBMITTED } }),
      this.prisma.booking.count({ where: { status: { in: [...ACTIVE, BookingStatus.COMPLETED] }, startsAt: { gte: dayStart, lt: dayEnd } } }),
      this.prisma.booking.count({ where: { status: BookingStatus.COMPLETED } }),
      this.prisma.booking.count({ where: { status: { in: [BookingStatus.COMPLETED, BookingStatus.CANCELLED] } } }),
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
      },
    };
  }
}
