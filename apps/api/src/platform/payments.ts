import {
  BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Inject, Injectable, Logger, NotFoundException,
  OnModuleDestroy, OnModuleInit, Param, ParseUUIDPipe, Post, ServiceUnavailableException,
} from "@nestjs/common";
import { SkipThrottle, Throttle } from "@nestjs/throttler";
import { CurrentUser, Public } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { Checkout, Prisma } from "../generated/prisma/client";
import type { CheckoutPurpose } from "../generated/prisma/enums";
import { scheduleConflict } from "../dashboard/group-courses.service";
import { PrismaService } from "../prisma/prisma.service";
import type { PaymentProvider } from "./payment-provider";

type Tx = Prisma.TransactionClient;
export const PROVIDER = "PAYMENT_PROVIDER";
const DAY = 86400000;
/** Money may arrive moments after the hold ends, so unpaid orders are closed a little later. */
const GRACE = 120000;

export type NewCheckout = {
  userId: string; purpose: CheckoutPurpose; targetId: string; description: string;
  listMinor: number; currency: string; minutes: number; coupon?: string;
};

@Injectable()
export class PaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("Payments");
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(private readonly db: PrismaService, @Inject(PROVIDER) readonly provider: PaymentProvider | null) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 60_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      await this.closeUnpaid();
      await this.sendRefunds();
    } catch (error) {
      this.logger.warn("Payment housekeeping failed: " + String(error));
    } finally {
      this.busy = false;
    }
  }

  /** Creates the order inside the caller's transaction. A fully discounted order is settled at once. */
  async createCheckout(tx: Tx, order: NewCheckout): Promise<Checkout> {
    if (!this.provider) throw new ServiceUnavailableException("Payments are not available");
    const coupon = order.coupon ? await this.claimCoupon(tx, order.coupon, order.userId, order.purpose) : null;
    const discountMinor = coupon ? Math.round((order.listMinor * coupon.percent) / 100) : 0;
    const amountMinor = order.listMinor - discountMinor;
    if (amountMinor > 0 && amountMinor < 100) throw new BadRequestException("The amount is below the minimum payment");
    const row = await tx.checkout.create({
      data: {
        userId: order.userId, purpose: order.purpose, targetId: order.targetId, description: order.description.slice(0, 200),
        listMinor: order.listMinor, discountMinor, amountMinor, currency: order.currency, couponId: coupon?.id,
        provider: amountMinor ? this.provider.name : "COUPON", expiresAt: new Date(Date.now() + order.minutes * 60000),
      },
    });
    return amountMinor ? row : this.settleIn(tx, row.id, null);
  }

  private async claimCoupon(tx: Tx, code: string, userId: string, purpose: CheckoutPurpose) {
    // The row lock makes the redemption count reliable when two buyers use the last one together.
    await tx.$queryRaw`SELECT id FROM \`Coupon\` WHERE code = ${code.trim().toUpperCase()} FOR UPDATE`;
    const coupon = await tx.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
    const now = new Date();
    if (!coupon?.isActive || (coupon.expiresAt && coupon.expiresAt <= now) || (coupon.purpose && coupon.purpose !== purpose))
      throw new BadRequestException("This discount code is not valid");
    const used = { couponId: coupon.id, OR: [{ status: "PAID" as const }, { status: "PENDING" as const, expiresAt: { gt: now } }] };
    if (await tx.checkout.count({ where: { ...used, userId } })) throw new BadRequestException("You have already used this discount code");
    if (coupon.maxRedemptions !== null && (await tx.checkout.count({ where: used })) >= coupon.maxRedemptions)
      throw new BadRequestException("This discount code has been used up");
    return coupon;
  }

  /** Returns the provider page for an unpaid order, creating it on first use. */
  async open(userId: string, id: string) {
    const row = await this.db.checkout.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException();
    if (row.status !== "PENDING" || row.expiresAt <= new Date()) throw new ConflictException("This payment is no longer open");
    if (row.payUrl) return { payUrl: row.payUrl };
    if (!this.provider) throw new ServiceUnavailableException("Payments are not available");
    const created = await this.provider.create(row).catch((error) => {
      this.logger.error("Could not open a payment page: " + String(error));
      throw new ServiceUnavailableException("The payment provider is not responding");
    });
    // Two tabs may race. Only the stored page is ever given to the buyer.
    await this.db.checkout.updateMany({
      where: { id, payUrl: null }, data: { providerReference: created.reference, payUrl: created.payUrl },
    });
    return this.db.checkout.findUniqueOrThrow({ where: { id }, select: { payUrl: true } });
  }

  /** Asks the provider, never the browser or the webhook body, whether the money arrived. */
  async sync(row: Pick<Checkout, "id" | "status" | "providerReference" | "amountMinor" | "currency">) {
    if (!this.provider || !row.providerReference || !["PENDING", "EXPIRED"].includes(row.status)) return;
    const state = await this.provider.state(row.providerReference);
    if (!state.paid) return;
    if (state.amountMinor !== row.amountMinor || state.currency !== row.currency) {
      this.logger.error("Payment amount mismatch for checkout " + row.id);
      return;
    }
    await this.settle(row.id, state.paymentId);
  }

  settle(id: string, paymentId: string | null) {
    return this.db.$transaction((tx) => this.settleIn(tx, id, paymentId), { isolationLevel: "ReadCommitted" });
  }

  private async settleIn(tx: Tx, id: string, paymentId: string | null): Promise<Checkout> {
    await tx.$queryRaw`SELECT id FROM \`Checkout\` WHERE id = ${id} FOR UPDATE`;
    const row = await tx.checkout.findUniqueOrThrow({ where: { id } });
    if (!["PENDING", "EXPIRED"].includes(row.status)) return row;
    const delivered = await this.deliver(tx, row);
    await tx.auditLog.create({
      data: { actorId: row.userId, action: "payment.received", resourceType: "Checkout", resourceId: id, metadata: { purpose: row.purpose, delivered } },
    });
    return tx.checkout.update({
      where: { id },
      data: {
        paidAt: new Date(), providerPayment: paymentId,
        ...(delivered ? { status: "PAID" } : { status: row.amountMinor ? "REFUND_PENDING" : "REFUNDED", refundReason: "The order was no longer available" }),
      },
    });
  }

  private async deliver(tx: Tx, row: Checkout) {
    if (row.purpose === "BOOKING") {
      const booking = await tx.booking.findUniqueOrThrow({ where: { id: row.targetId } });
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id IN (${booking.studentId}, ${booking.tutorId}) ORDER BY id FOR UPDATE`;
      const now = new Date();
      const late = !booking.paymentHoldExpiresAt || booking.paymentHoldExpiresAt <= now;
      // A hold that ended no longer protects the slot, so someone else may have taken it.
      if (late && (booking.startsAt <= now || (await scheduleConflict(tx, booking, [booking])))) return false;
      const updated = await tx.booking.updateMany({
        where: { id: booking.id, status: { in: ["PENDING_PAYMENT", "EXPIRED"] } },
        data: { status: "CONFIRMED", paymentHoldExpiresAt: null },
      });
      if (!updated.count) return false;
      await tx.lessonSession.upsert({
        where: { bookingId: booking.id }, update: { status: "SCHEDULED" }, create: { bookingId: booking.id, status: "SCHEDULED" },
      });
      return true;
    }
    if (row.purpose === "PACKAGE")
      return !!(await tx.studentPackage.updateMany({ where: { id: row.targetId, status: "PENDING" }, data: { status: "ACTIVE" } })).count;
    const subscription = await tx.subscription.findUniqueOrThrow({ where: { id: row.targetId } });
    await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${subscription.tutorId} FOR UPDATE`;
    // A renewal paid early starts when the current period ends.
    const current = await tx.subscription.findFirst({
      where: { tutorId: subscription.tutorId, status: { in: ["TRIAL", "ACTIVE"] }, endsAt: { gt: new Date() } }, orderBy: { endsAt: "desc" },
    });
    const startsAt = current?.endsAt ?? new Date();
    return !!(await tx.subscription.updateMany({
      where: { id: subscription.id, status: "PENDING" },
      data: { status: "ACTIVE", startsAt, endsAt: new Date(+startsAt + subscription.days * DAY) },
    })).count;
  }

  /** Marks the order of a cancelled booking (or refunded package) for refund. Unpaid orders are simply closed. */
  async release(tx: Tx, purpose: CheckoutPurpose, targetId: string, reason: string) {
    const now = new Date();
    await tx.checkout.updateMany({ where: { purpose, targetId, status: "PENDING" }, data: { status: "EXPIRED" } });
    await tx.checkout.updateMany({
      where: { purpose, targetId, status: "PAID", amountMinor: 0 }, data: { status: "REFUNDED", refundedAt: now, refundReason: reason },
    });
    const { count } = await tx.checkout.updateMany({
      where: { purpose, targetId, status: "PAID" }, data: { status: "REFUND_PENDING", expiresAt: now, refundReason: reason },
    });
    return count > 0;
  }

  async closeUnpaid() {
    const due = await this.db.checkout.findMany({
      where: { status: "PENDING", expiresAt: { lt: new Date(Date.now() - GRACE) } }, take: 50, orderBy: { expiresAt: "asc" },
    });
    for (const row of due) {
      try {
        await this.sync(row);
        await this.db.$transaction(async (tx) => {
          const closed = await tx.checkout.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "EXPIRED" } });
          if (closed.count && row.purpose === "BOOKING")
            await tx.booking.updateMany({ where: { id: row.targetId, status: "PENDING_PAYMENT" }, data: { status: "EXPIRED" } });
        });
      } catch (error) {
        this.logger.warn("Could not close checkout " + row.id + ": " + String(error));
      }
    }
  }

  async sendRefunds() {
    if (!this.provider) return;
    const now = new Date();
    const due = await this.db.checkout.findMany({ where: { status: "REFUND_PENDING", expiresAt: { lte: now } }, take: 20 });
    for (const row of due) {
      // expiresAt doubles as a lease here, so two server processes never refund the same order together.
      const claimed = await this.db.checkout.updateMany({
        where: { id: row.id, status: "REFUND_PENDING", expiresAt: row.expiresAt }, data: { expiresAt: new Date(+now + 300000) },
      });
      if (!claimed.count) continue;
      try {
        if (row.provider !== this.provider.name) throw new Error("Paid through " + row.provider);
        await this.provider.refund(row.providerReference!, row.amountMinor);
        await this.db.checkout.update({ where: { id: row.id }, data: { status: "REFUNDED", refundedAt: new Date() } });
      } catch (error) {
        this.logger.error("Refund of checkout " + row.id + " failed and will be retried: " + String(error));
      }
    }
  }
}

const view = {
  id: true, number: true, purpose: true, targetId: true, description: true, status: true, listMinor: true, discountMinor: true,
  amountMinor: true, currency: true, provider: true, expiresAt: true, paidAt: true, refundedAt: true, createdAt: true,
} as const;

@Controller()
export class PaymentsController {
  constructor(private readonly db: PrismaService, private readonly payments: PaymentsService) {}

  @Get("checkouts")
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.db.checkout.findMany({ where: { userId: user.id }, select: view, orderBy: { createdAt: "desc" }, take: 200 });
  }

  @Get("checkouts/:id")
  async one(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    const row = await this.db.checkout.findFirst({ where: { id, userId: user.id } });
    if (!row) throw new NotFoundException();
    // The buyer lands here straight after paying, often before the webhook does.
    if (row.status === "PENDING") await this.payments.sync(row).catch(() => undefined);
    return this.db.checkout.findUniqueOrThrow({ where: { id }, select: view });
  }

  @Post("checkouts/:id/pay")
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  pay(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.payments.open(user.id, id);
  }

  /** Development only: stands in for the provider's payment page. */
  @Post("checkouts/:id/sandbox")
  async sandbox(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    if (this.payments.provider?.name !== "SANDBOX") throw new NotFoundException();
    const row = await this.db.checkout.findFirst({ where: { id, userId: user.id, status: "PENDING", provider: "SANDBOX" } });
    if (!row) throw new ConflictException("This payment is no longer open");
    await this.payments.settle(id, "sandbox");
    return { ok: true };
  }

  /** Called by the provider. The body only says which invoice to look up; its contents are never trusted. */
  @Public()
  @SkipThrottle()
  @Post("payments/webhook")
  @HttpCode(200)
  async webhook(@Body() body: Record<string, unknown>) {
    const data = body?.data as Record<string, unknown> | undefined;
    const references = [data?.invoice_id, body?.invoice_id, body?.id].filter((v): v is string => typeof v === "string" && v.length <= 120);
    if (!references.length) return { ok: true };
    const row = await this.db.checkout.findFirst({ where: { providerReference: { in: references } } });
    if (row) await this.payments.sync(row);
    return { ok: true };
  }
}
