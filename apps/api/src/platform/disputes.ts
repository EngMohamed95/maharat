import { Body, ConflictException, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { IsIn, IsString, IsUUID, Length } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { DisputeStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { minutesPresent } from "./attendance";
import { PaymentsService } from "./payments";
import { SettingsService } from "./settings";

export const REASONS = ["TUTOR_ABSENT", "TUTOR_LATE", "TECHNICAL", "QUALITY", "OTHER"] as const;
class DisputeDto {
  @IsUUID() bookingId!: string;
  @IsIn(REASONS) reason!: (typeof REASONS)[number];
  @IsString() @Length(10, 3000) details!: string;
}

@Injectable()
export class DisputesService {
  constructor(private readonly db: PrismaService, private readonly settings: SettingsService, private readonly payments: PaymentsService) {}

  async open(student: AuthenticatedUser, dto: DisputeDto) {
    const { escrowHours } = await this.settings.get();
    return this.db.$transaction(async (tx) => {
      const booking = await tx.booking.findFirst({ where: { id: dto.bookingId, studentId: student.id } });
      if (!booking) throw new NotFoundException();
      // Payouts take the same lock, so a lesson is either paid out or disputed, never both.
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${booking.tutorId} FOR UPDATE`;
      if (!booking.priceMinor) throw new ConflictException("Only paid lessons can be disputed");
      if (booking.startsAt > new Date()) throw new ConflictException("The lesson has not started yet");
      if (booking.status === "COMPLETED") {
        const earned = await tx.ledgerEntry.findFirst({ where: { bookingId: booking.id, direction: "CREDIT" }, orderBy: { account: "asc" }, include: { payoutItem: true } });
        if (!earned || earned.payoutItem || +earned.createdAt + escrowHours * 3600_000 <= Date.now()) throw new ConflictException({ message: "The time to dispute this lesson has passed", code: "DISPUTE_LATE" });
      } else if (booking.status !== "CONFIRMED") throw new ConflictException("This lesson cannot be disputed");
      if (await tx.dispute.count({ where: { bookingId: booking.id } })) throw new ConflictException("This lesson already has a dispute");
      const row = await tx.dispute.create({ data: { bookingId: booking.id, openedById: student.id, reason: dto.reason, details: dto.details.trim() }, select: { id: true } });
      await tx.auditLog.create({ data: { actorId: student.id, action: "dispute.opened", resourceType: "Booking", resourceId: booking.id, metadata: { reason: dto.reason } } });
      return row;
    }, { isolationLevel: "ReadCommitted" });
  }

  async list(status: DisputeStatus) {
    const person = { select: { id: true, displayName: true, email: true } };
    const rows = await this.db.dispute.findMany({
      where: { status }, orderBy: { createdAt: status === "OPEN" ? "asc" : "desc" }, take: 100,
      include: { booking: { include: { student: person, tutor: person, attendance: true } } },
    });
    return rows.map(({ booking, ...row }) => {
      const side = (userId: string) => {
        const stays = booking.attendance.filter((entry) => entry.userId === userId);
        return {
          minutes: minutesPresent(stays),
          firstJoin: stays.length ? new Date(Math.min(...stays.map((entry) => +entry.joinedAt))) : null,
          lastSeen: stays.length ? new Date(Math.max(...stays.map((entry) => +entry.lastSeenAt))) : null,
        };
      };
      return {
        ...row,
        lesson: {
          id: booking.id, startsAt: booking.startsAt, endsAt: booking.endsAt, status: booking.status, priceMinor: booking.priceMinor, currency: booking.currency,
          fromPackage: !!booking.studentPackageId, student: booking.student, tutor: booking.tutor,
        },
        attendance: { student: side(booking.studentId), tutor: side(booking.tutorId) },
      };
    });
  }

  async decide(admin: AuthenticatedUser, id: string, refund: boolean, resolution: string) {
    return this.db.$transaction(async (tx) => {
      const dispute = await tx.dispute.findUnique({ where: { id }, include: { booking: { select: { tutorId: true } } } });
      if (!dispute) throw new NotFoundException();
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${dispute.booking.tutorId} FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM \`Booking\` WHERE id = ${dispute.bookingId} FOR UPDATE`;
      const decided = await tx.dispute.updateMany({
        where: { id, status: "OPEN" }, data: { status: refund ? "REFUNDED" : "REJECTED", resolution: resolution.trim(), resolvedBy: admin.id, resolvedAt: new Date() },
      });
      if (!decided.count) throw new ConflictException("This dispute has already been decided");
      if (refund) await this.refund(tx, dispute.bookingId);
      await tx.auditLog.create({ data: { actorId: admin.id, action: refund ? "dispute.refunded" : "dispute.rejected", resourceType: "Booking", resourceId: dispute.bookingId } });
      return { ok: true };
    }, { isolationLevel: "ReadCommitted" });
  }

  private async refund(tx: Parameters<PaymentsService["release"]>[0], bookingId: string) {
    const booking = await tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
    if (booking.status === "CONFIRMED") {
      await tx.booking.update({ where: { id: bookingId }, data: { status: "CANCELLED", cancelledAt: new Date(), cancellationReason: "Refunded after a dispute" } });
      await tx.lessonSession.updateMany({ where: { bookingId, status: "SCHEDULED" }, data: { status: "CANCELLED" } });
    } else if (booking.status === "COMPLETED") {
      const earned = await tx.ledgerEntry.findMany({ where: { bookingId, direction: "CREDIT" } });
      await tx.ledgerEntry.createMany({
        data: earned.map((row) => ({ bookingId, account: row.account, direction: "DEBIT" as const, amountMinor: row.amountMinor, currency: row.currency, description: "Reversed after a dispute" })),
      });
    } else throw new ConflictException("This lesson was already cancelled");
    if (booking.studentPackageId) await tx.studentPackage.update({ where: { id: booking.studentPackageId }, data: { lessonsLeft: { increment: 1 } } });
    else await this.payments.release(tx, "BOOKING", bookingId, "Refunded after a dispute");
  }
}

@Roles("STUDENT")
@Controller("disputes")
export class DisputesController {
  constructor(private readonly db: PrismaService, private readonly disputes: DisputesService) {}

  @Get()
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.db.dispute.findMany({
      where: { openedById: user.id }, orderBy: { createdAt: "desc" },
      select: { id: true, bookingId: true, reason: true, details: true, status: true, resolution: true, createdAt: true, resolvedAt: true },
    });
  }

  @Get("booking/:id")
  async forBooking(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) bookingId: string) {
    return { dispute: await this.db.dispute.findFirst({ where: { bookingId, openedById: user.id }, select: { reason: true, details: true, status: true, resolution: true, createdAt: true } }) };
  }

  @Post()
  open(@CurrentUser() user: AuthenticatedUser, @Body() dto: DisputeDto) {
    return this.disputes.open(user, dto);
  }
}
