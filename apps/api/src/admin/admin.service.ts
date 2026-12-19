import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { hash, verify } from "argon2";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { Prisma } from "../generated/prisma/client";
import { ApplicationStatus, BookingStatus, RoleName, TutorProfileStatus, UserStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";

export type ApplicationDecision = "approve" | "reject";

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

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
                hourlyRateMinor: true,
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
    return this.prisma.$transaction(async (tx) => {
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
      return tx.tutorApplication.findUniqueOrThrow({
        where: { id },
        select: { id: true, status: true, reviewedAt: true, reviewNotes: true, applicantId: true },
      });
    });
  }

  async activity(page: number, pageSize: number, action?: string) {
    const where = action ? { action: { startsWith: action } } : {};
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
        ? { OR: [{ email: { contains: search, mode: "insensitive" } }, { displayName: { contains: search, mode: "insensitive" } }] }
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

  async resetPassword(admin: AuthenticatedUser, id: string, adminPassword: string, newPassword: string) {
    const actor = await this.prisma.user.findUnique({
      where: { id: admin.id }, select: { passwordHash: true },
    });
    if (!actor || !(await verify(actor.passwordHash, adminPassword))) {
      throw new ForbiddenException("Admin verification failed");
    }
    const passwordHash = await hash(newPassword);
    return this.prisma.$transaction(async (tx) => {
      // Lock in a consistent order if two admins are changing each other's credentials.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id IN (${admin.id}::uuid, ${id}::uuid) ORDER BY id FOR UPDATE`;
      const active = await tx.session.findFirst({
        where: {
          id: admin.sessionId, userId: admin.id, expiresAt: { gt: new Date() },
          user: { status: "ACTIVE", passwordHash: actor.passwordHash, roles: { some: { role: { name: "ADMIN" } } } },
        },
        select: { id: true },
      });
      if (!active) throw new ForbiddenException("Please sign in again");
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
    const party = search ? { OR: [{ displayName: { contains: search, mode: "insensitive" as const } }, { email: { contains: search, mode: "insensitive" as const } }] } : undefined;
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
          priceMinor: true,
          platformFeeMinor: true,
          currency: true,
          cancellationReason: true,
          createdAt: true,
          student: { select: { id: true, displayName: true, email: true } },
          tutor: { select: { id: true, displayName: true, email: true } },
          payments: { select: { status: true } },
        },
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { items, total, page: filter.page, pageSize: filter.pageSize };
  }
}
