import { COURSE_MESSAGE, SIGNUP_CODE } from "../auth/auth.constants";
import { AccountMail, queuedEmail } from "../mail/account-mail";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { hash, verify } from "../auth/password";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { Prisma } from "../generated/prisma/client";
import { ApplicationStatus, BookingStatus, RoleName, TutorProfileStatus, UserStatus } from "../generated/prisma/enums";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { filesDir } from "../platform/storage";
import { PrismaService } from "../prisma/prisma.service";

export type ApplicationDecision = "approve" | "reject";

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService, private readonly mail: AccountMail) {}

  async listApplications(status: ApplicationStatus) {
    const applications = await this.prisma.tutorApplication.findMany({
      where: { status },
      orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
      take: 50,
      select: {
        id: true,
        status: true,
        submittedAt: true,
        reviewedAt: true,
        reviewNotes: true,
        applicant: {
          select: {
            id: true,
            displayName: true,
            email: true,
            tutorProfile: {
              select: {
                headline: true,
                currency: true,
                status: true,
                languages: { select: { language: { select: { code: true, nameAr: true, nameEn: true } } } },
              },
            },
          },
        },
        _count: { select: { documents: true } },
      },
    });
    return applications.map(({ _count, ...application }) => ({ ...application, documentCount: _count.documents }));
  }

  async decide(admin: AuthenticatedUser, id: string, decision: ApplicationDecision, notes?: string) {
    const nextStatus = decision === "approve" ? ApplicationStatus.APPROVED : ApplicationStatus.REJECTED;
    const result = await this.prisma.$transaction(async (tx) => {
      const application = await tx.tutorApplication.findUnique({
        where: { id },
        select: { id: true, applicantId: true, applicant: { select: { tutorProfile: { select: { id: true } } } } },
      });
      if (!application) throw new NotFoundException("Tutor application not found");
      if (decision === "approve" && !application.applicant.tutorProfile) {
        throw new ConflictException("Applicant has no tutor profile to approve");
      }

      // Compare-and-set: only a SUBMITTED application can be decided, so concurrent reviewers cannot both win.
      const now = new Date();
      const updated = await tx.tutorApplication.updateMany({
        where: { id, status: ApplicationStatus.SUBMITTED },
        data: { status: nextStatus, reviewerId: admin.id, reviewedAt: now, reviewNotes: notes?.trim() || null },
      });
      if (updated.count !== 1) throw new ConflictException("Only submitted applications can be reviewed");

      if (application.applicant.tutorProfile) {
        await tx.tutorProfile.update({
          where: { id: application.applicant.tutorProfile.id },
          data:
            decision === "approve"
              ? { status: TutorProfileStatus.APPROVED, approvedAt: now }
              : { status: TutorProfileStatus.REJECTED, approvedAt: null },
        });
      }
      if (decision === "approve") {
        const tutorRole = await tx.role.findUniqueOrThrow({ where: { name: RoleName.TUTOR } });
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: application.applicantId, roleId: tutorRole.id } },
          update: {},
          create: { userId: application.applicantId, roleId: tutorRole.id, grantedBy: admin.id },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: decision === "approve" ? "tutor_application.approved" : "tutor_application.rejected",
          resourceType: "TutorApplication",
          resourceId: id,
          metadata: { applicantId: application.applicantId, notes: notes?.trim() || null },
        },
      });
      await tx.auditLog.create({ data: { actorId: application.applicantId, ...queuedEmail(decision === "approve" ? "approved" : "rejected") } });
      return tx.tutorApplication.findUniqueOrThrow({
        where: { id },
        select: { id: true, status: true, reviewedAt: true, reviewNotes: true, applicantId: true },
      });
    });
    this.mail.wake();
    return result;
  }

  async activity(page: number, pageSize: number, action?: string) {
    // Emailed codes are short-lived credentials and chat messages are private to the course, not activity.
    const where = { resourceType: { notIn: [SIGNUP_CODE, COURSE_MESSAGE] }, ...(action ? { action: { startsWith: action } } : {}) };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          action: true,
          resourceType: true,
          resourceId: true,
          ipAddress: true,
          metadata: true,
          createdAt: true,
          actor: { select: { displayName: true, email: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  async listUsers(filter: { page: number; pageSize: number; search?: string; role?: RoleName; status?: UserStatus }) {
    const search = filter.search?.trim();
    const where: Prisma.UserWhereInput = {
      ...(search
        ? { OR: [{ email: { contains: search } }, { displayName: { contains: search } }] }
        : {}),
      ...(filter.role ? { roles: { some: { role: { name: filter.role } } } } : {}),
      ...(filter.status ? { status: filter.status } : { status: { not: UserStatus.DELETED } }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        select: {
          id: true,
          email: true,
          displayName: true,
          status: true,
          createdAt: true,
          roles: { select: { role: { select: { name: true } } } },
          tutorProfile: { select: { status: true } },
          sessions: { select: { lastSeenAt: true }, orderBy: { lastSeenAt: "desc" }, take: 1 },
          _count: { select: { studentBookings: true, tutorBookings: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    const items = rows.map(({ roles, sessions, _count, ...user }) => ({
      ...user,
      roles: roles.map((entry) => entry.role.name),
      lastSeenAt: sessions[0]?.lastSeenAt ?? null,
      bookingCount: _count.studentBookings + _count.tutorBookings,
    }));
    return { items, total, page: filter.page, pageSize: filter.pageSize };
  }

  private async verifiedChange<T>(admin: AuthenticatedUser, id: string, adminPassword: string, apply: (tx: Prisma.TransactionClient) => Promise<T>) {
    const actor = await this.prisma.user.findUnique({
      where: { id: admin.id }, select: { passwordHash: true },
    });
    if (!actor || !(await verify(actor.passwordHash, adminPassword))) {
      throw new ForbiddenException("Admin verification failed");
    }
    return this.prisma.$transaction(async (tx) => {
      // Lock in a consistent order if two admins are changing each other's credentials.
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id IN (${admin.id}, ${id}) ORDER BY id FOR UPDATE`;
      const active = await tx.session.findFirst({
        where: {
          id: admin.sessionId, userId: admin.id, expiresAt: { gt: new Date() },
          user: { status: "ACTIVE", passwordHash: actor.passwordHash, roles: { some: { role: { name: "ADMIN" } } } },
        },
        select: { id: true },
      });
      if (!active) throw new ForbiddenException("Please sign in again");
      return apply(tx);
    });
  }

  async deleteAccount(admin: AuthenticatedUser, id: string, adminPassword: string) {
    if (admin.id === id) throw new BadRequestException("Cannot delete your own account");
    const files: string[] = [];
    const result = await this.verifiedChange(admin, id, adminPassword, async (tx) => {
      const user = await tx.user.findUnique({
        where: { id },
        select: { status: true, _count: { select: {
          studentBookings: true, tutorBookings: true, payouts: true, enrollments: true,
          reviewsWritten: true, reviewsReceived: true,
          checkouts: true, boughtPackages: true, soldPackages: true,
          courses: { where: { enrollments: { some: {} } } },
        } } },
      });
      if (!user || user.status === UserStatus.DELETED) throw new NotFoundException("User not found");
      const future = { sessions: { some: { endsAt: { gt: new Date() } } } };
      const pending = await tx.user.count({ where: { id, OR: [
        { studentBookings: { some: { status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } } } },
        { tutorBookings: { some: { status: { in: ["PENDING_PAYMENT", "CONFIRMED"] } } } },
        { payouts: { some: { status: { in: ["PENDING", "PROCESSING"] } } } },
        { checkouts: { some: { status: { in: ["PENDING", "REFUND_PENDING"] } } } },
        { boughtPackages: { some: { status: "ACTIVE", lessonsLeft: { gt: 0 } } } },
        { soldPackages: { some: { status: "ACTIVE", lessonsLeft: { gt: 0 } } } },
        // Earned money that was never paid out.
        { tutorBookings: { some: { ledgerEntries: { some: { account: "TUTOR_PAYABLE", direction: "CREDIT", payoutItem: null } }, OR: [{ dispute: null }, { dispute: { status: { not: "REFUNDED" } } }] } } },
        { courses: { some: { ...future, enrollments: { some: { status: "ACTIVE" } } } } },
        { enrollments: { some: { status: "ACTIVE", course: future } } },
      ] } });
      if (pending) throw new ConflictException("Resolve outstanding bookings, courses or payouts first");
      await tx.tutorApplication.deleteMany({ where: { applicantId: id } });
      // Identity papers and other uploads do not outlive the account.
      files.push(...(await tx.storedFile.findMany({ where: { ownerId: id }, select: { id: true } })).map((file) => file.id));
      await tx.storedFile.deleteMany({ where: { ownerId: id } });
      const history = Object.values(user._count).some(Boolean);
      if (history) {
        // Keep the foreign key for past payments and lessons, without reusable credentials.
        await tx.session.deleteMany({ where: { userId: id } });
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.studentProfile.deleteMany({ where: { userId: id } });
        await tx.tutorProfile.deleteMany({ where: { userId: id } });
        await tx.tutorOffer.deleteMany({ where: { tutorId: id } });
        await tx.tutorSubject.deleteMany({ where: { tutorId: id } });
        await tx.lessonPackage.deleteMany({ where: { tutorId: id } });
        await tx.payoutAccount.deleteMany({ where: { tutorId: id } });
        await tx.course.deleteMany({ where: { tutorId: id, enrollments: { none: {} }, bookings: { none: {} } } });
        await tx.user.update({ where: { id }, data: {
          status: "DELETED", email: id + "@deleted.invalid", passwordHash: "deleted",
          displayName: "حساب محذوف", avatar: null, emailVerifiedAt: null,
        } });
      } else {
        await tx.user.delete({ where: { id } });
      }
      await tx.auditLog.create({ data: {
        actorId: admin.id, action: "user.deleted", resourceType: "User", resourceId: id, metadata: { history },
      } });
      return { id };
    });
    const root = filesDir();
    if (root) await Promise.all(files.map((file) => rm(join(root, "uploads", file), { force: true }).catch(() => undefined)));
    return result;
  }

  async resetPassword(admin: AuthenticatedUser, id: string, adminPassword: string, newPassword: string) {
    return this.verifiedChange(admin, id, adminPassword, async (tx) => {
      const passwordHash = await hash(newPassword);
      const updated = await tx.user.updateMany({
        where: { id, status: { not: UserStatus.DELETED } }, data: { passwordHash },
      });
      if (!updated.count) throw new NotFoundException("User not found");
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.auditLog.create({
        data: { actorId: admin.id, action: "user.password_reset", resourceType: "User", resourceId: id },
      });
      return { id };
    });
  }

  async setUserStatus(admin: AuthenticatedUser, id: string, status: typeof UserStatus.ACTIVE | typeof UserStatus.SUSPENDED) {
    if (id === admin.id) throw new BadRequestException("You cannot change your own account status");
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id }, select: { status: true, roles: { select: { role: { select: { name: true } } } } } });
      if (!user || user.status === UserStatus.DELETED) throw new NotFoundException("User not found");
      if (user.roles.some((entry) => entry.role.name === RoleName.ADMIN)) throw new ForbiddenException("Administrator accounts cannot be suspended here");
      const from = status === UserStatus.SUSPENDED ? UserStatus.ACTIVE : UserStatus.SUSPENDED;
      const updated = await tx.user.updateMany({ where: { id, status: from }, data: { status } });
      if (updated.count !== 1) throw new ConflictException(status === UserStatus.SUSPENDED ? "User is not active" : "User is not suspended");
      // Suspension takes effect immediately: every open session of the user is revoked.
      if (status === UserStatus.SUSPENDED) await tx.session.deleteMany({ where: { userId: id } });
      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: status === UserStatus.SUSPENDED ? "user.suspended" : "user.reactivated",
          resourceType: "User",
          resourceId: id,
        },
      });
      return { id, status };
    });
  }

  async listBookings(filter: { page: number; pageSize: number; status?: BookingStatus; search?: string }) {
    const search = filter.search?.trim();
    const party = search ? { OR: [{ displayName: { contains: search } }, { email: { contains: search } }] } : undefined;
    const where: Prisma.BookingWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(party ? { OR: [{ student: party }, { tutor: party }] } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.booking.findMany({
        where,
        orderBy: { startsAt: "desc" },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        select: {
          id: true,
          status: true,
          type: true,
          startsAt: true,
          endsAt: true,
          currency: true,
          priceMinor: true,
          cancellationReason: true,
          createdAt: true,
          student: { select: { id: true, displayName: true, email: true } },
          tutor: { select: { id: true, displayName: true, email: true } },
        },
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { items, total, page: filter.page, pageSize: filter.pageSize };
  }
}
