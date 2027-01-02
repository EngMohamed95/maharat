import { Body, ConflictException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from "@nestjs/common";
import { IsBoolean, IsEnum, IsIn, IsInt, IsISO8601, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CURRENCIES } from "../common/regional";
import { CheckoutPurpose, DisputeStatus, DocumentStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { DisputesService } from "./disputes";
import { PaymentsService } from "./payments";
import { SettingsService } from "./settings";
import { filesDir } from "./storage";
import { decryptIban, WalletService } from "./wallet";

class SettingsDto {
  @IsOptional() @IsBoolean() paymentsEnabled?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(90) commissionPercent?: number;
  @IsOptional() @IsInt() @Min(5) @Max(120) holdMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(720) escrowHours?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) minPayoutMinor?: number;
  @IsOptional() @IsInt() @Min(-1) @Max(6) payoutWeekday?: number;
  @IsOptional() @IsIn([30, 60]) trialMaxMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100) trialsPerStudent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(365) freeDays?: number;
  @IsOptional() @IsBoolean() subscriptionRequired?: boolean;
}
class PlanDto {
  @Length(2, 100) @Matches(/\S.*\S/) nameAr!: string;
  @Length(2, 100) @Matches(/\S.*\S/) nameEn!: string;
  @IsInt() @Min(1) @Max(1_000_000) price!: number;
  @IsIn(CURRENCIES) currency!: string;
  @IsInt() @Min(1) @Max(730) days!: number;
}
class CouponDto {
  @Matches(/^[A-Za-z0-9_-]{3,40}$/) code!: string;
  @IsInt() @Min(1) @Max(100) percent!: number;
  @IsOptional() @IsEnum(CheckoutPurpose) purpose?: CheckoutPurpose;
  @IsOptional() @IsInt() @Min(1) @Max(1_000_000) maxRedemptions?: number;
  @IsOptional() @IsISO8601({ strict: true }) expiresAt?: string;
}
class SubjectDto {
  @Length(2, 100) @Matches(/\S.*\S/) nameAr!: string;
  @Length(2, 100) @Matches(/\S.*\S/) nameEn!: string;
}
class ActiveDto {
  @IsBoolean() isActive!: boolean;
}
class ReviewDto {
  @IsIn(["VERIFIED", "REJECTED"]) status!: "VERIFIED" | "REJECTED";
}
class PayoutDto {
  @IsIn(["approve", "paid", "cancel"]) action!: "approve" | "paid" | "cancel";
  @IsOptional() @IsString() @Length(3, 200) @Matches(/\S.*\S/) reference?: string;
}
class DecisionDto {
  @IsBoolean() refund!: boolean;
  @IsString() @Length(5, 1000) @Matches(/\S.*\S/) resolution!: string;
}
class DisputeQuery {
  @IsOptional() @IsEnum(DisputeStatus) status?: DisputeStatus;
}
class DocumentQuery {
  @IsOptional() @IsEnum(DocumentStatus) @MaxLength(20) status?: DocumentStatus;
}

type Row = { currency: string; amount: unknown };
/** SUM comes back from MariaDB as a decimal string. */
const money = (rows: Row[]) => rows.map((row) => ({ currency: row.currency, amountMinor: Number(row.amount) })).filter((row) => row.amountMinor);

@Roles("ADMIN")
@Controller("admin")
export class PlatformAdminController {
  constructor(
    private readonly db: PrismaService, private readonly settings: SettingsService, private readonly payments: PaymentsService,
    private readonly wallet: WalletService, private readonly disputes: DisputesService,
  ) {}

  private log(admin: AuthenticatedUser, action: string, resourceType: string, resourceId: string, metadata?: object) {
    return this.db.auditLog.create({ data: { actorId: admin.id, action, resourceType, resourceId, metadata } });
  }

  @Get("metrics")
  async metrics() {
    const month = new Date(Date.now() - 30 * 86400000);
    const commission = (from: Date) => this.db.$queryRaw<Row[]>`
      SELECT currency, SUM(CASE WHEN direction = 'CREDIT' THEN amountMinor ELSE -amountMinor END) AS amount
      FROM \`LedgerEntry\` WHERE account = 'PLATFORM_REVENUE' AND createdAt >= ${from} GROUP BY currency`;
    const subscriptions = (from: Date) => this.db.$queryRaw<Row[]>`
      SELECT currency, SUM(amountMinor) AS amount FROM \`Checkout\`
      WHERE purpose = 'SUBSCRIPTION' AND status = 'PAID' AND paidAt >= ${from} GROUP BY currency`;
    const minutes = (from: Date) => this.db.$queryRaw<{ minutes: unknown }[]>`
      SELECT COALESCE(SUM(TIMESTAMPDIFF(SECOND, joinedAt, lastSeenAt)), 0) / 60 AS minutes FROM \`Attendance\` WHERE joinedAt >= ${from}`;
    const start = new Date(0);
    const [commissionMonth, commissionAll, subscriptionMonth, subscriptionAll, discounts, minutesMonth, minutesAll, trials, converted, subscribed, openDisputes, pendingDocuments, pendingPayouts] =
      await Promise.all([
        commission(month), commission(start), subscriptions(month), subscriptions(start),
        this.db.$queryRaw<Row[]>`SELECT currency, SUM(discountMinor) AS amount FROM \`Checkout\` WHERE status = 'PAID' AND purpose <> 'SUBSCRIPTION' GROUP BY currency`,
        minutes(month), minutes(start),
        this.db.user.count({ where: { subscriptions: { some: { status: "TRIAL" } } } }),
        this.db.user.count({ where: { AND: [{ subscriptions: { some: { status: "TRIAL" } } }, { subscriptions: { some: { status: "ACTIVE" } } }] } }),
        this.db.subscription.findMany({ where: { status: "ACTIVE", startsAt: { lte: new Date() }, endsAt: { gt: new Date() } }, distinct: ["tutorId"], select: { tutorId: true } }),
        this.db.dispute.count({ where: { status: "OPEN" } }),
        this.db.tutorDocument.count({ where: { status: "PENDING" } }),
        this.db.payout.count({ where: { status: { in: ["PENDING", "PROCESSING"] } } }),
      ]);
    return {
      commission: { month: money(commissionMonth), all: money(commissionAll) },
      subscriptions: { month: money(subscriptionMonth), all: money(subscriptionAll) },
      couponCost: money(discounts),
      streamingMinutes: { month: Math.round(Number(minutesMonth[0].minutes)), all: Math.round(Number(minutesAll[0].minutes)) },
      freeMonth: { started: trials, converted, percent: trials ? Math.round((converted / trials) * 100) : null },
      activeSubscribers: subscribed.length, openDisputes, pendingDocuments, pendingPayouts,
    };
  }

  // --- Verification ---
  @Get("verification")
  async verification(@Query() query: DocumentQuery) {
    const status = query.status ?? "PENDING";
    const person = { select: { id: true, displayName: true, email: true } };
    const [documents, videos] = await Promise.all([
      this.db.tutorDocument.findMany({ where: { status }, orderBy: { uploadedAt: "asc" }, take: 200, include: { application: { select: { status: true, applicant: person } } } }),
      this.db.tutorOffer.findMany({ where: { introVideoUrl: { not: null }, introVideoStatus: status }, orderBy: { updatedAt: "asc" }, take: 200, select: { tutorId: true, introVideoUrl: true, introVideoStatus: true, tutor: person } }),
    ]);
    const files = await this.db.storedFile.findMany({ where: { id: { in: documents.map((row) => row.storageKey) } }, select: { id: true, name: true, mime: true } });
    const byId = new Map(files.map((file) => [file.id, file]));
    return {
      documents: documents.map((row) => ({
        id: row.id, type: row.documentType, status: row.status, uploadedAt: row.uploadedAt, file: byId.get(row.storageKey) ?? null,
        tutor: row.application.applicant, applicationStatus: row.application.status,
      })),
      videos: videos.map((row) => ({ tutorId: row.tutorId, url: row.introVideoUrl, status: row.introVideoStatus, tutor: row.tutor })),
    };
  }

  @Patch("verification/documents/:id")
  async reviewDocument(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReviewDto) {
    const done = await this.db.tutorDocument.updateMany({ where: { id }, data: { status: dto.status, verifiedAt: dto.status === "VERIFIED" ? new Date() : null } });
    if (!done.count) throw new NotFoundException();
    await this.log(admin, "document." + dto.status.toLowerCase(), "TutorDocument", id);
    return { ok: true };
  }

  @Patch("verification/videos/:tutorId")
  async reviewVideo(@CurrentUser() admin: AuthenticatedUser, @Param("tutorId", ParseUUIDPipe) tutorId: string, @Body() dto: ReviewDto) {
    const done = await this.db.tutorOffer.updateMany({ where: { tutorId, introVideoUrl: { not: null } }, data: { introVideoStatus: dto.status } });
    if (!done.count) throw new NotFoundException();
    await this.log(admin, "intro_video." + dto.status.toLowerCase(), "User", tutorId);
    return { ok: true };
  }

  // --- Finance ---
  @Get("finance")
  async finance() {
    const { escrowHours } = await this.settings.get();
    const before = new Date(Date.now() - escrowHours * 3600_000);
    const person = { select: { id: true, displayName: true, email: true } };
    const [held, unpaid, packages, payouts, refunds] = await Promise.all([
      this.db.$queryRaw<Row[]>`
        SELECT c.currency, SUM(c.amountMinor) AS amount FROM \`Checkout\` c JOIN \`Booking\` b ON b.id = c.targetId
        WHERE c.purpose = 'BOOKING' AND c.status = 'PAID' AND b.status = 'CONFIRMED' GROUP BY c.currency`,
      this.db.ledgerEntry.findMany({
        where: { account: "TUTOR_PAYABLE", direction: "CREDIT", payoutItem: null, booking: { OR: [{ dispute: null }, { dispute: { status: { not: "REFUNDED" } } }] } },
        select: { amountMinor: true, currency: true, createdAt: true, booking: { select: { dispute: { select: { status: true } } } } },
      }),
      this.db.$queryRaw<Row[]>`
        SELECT currency, SUM(FLOOR(priceMinor / lessonsTotal) * lessonsLeft) AS amount FROM \`StudentPackage\` WHERE status = 'ACTIVE' GROUP BY currency`,
      this.db.payout.findMany({
        orderBy: { createdAt: "desc" }, take: 200,
        select: { id: true, status: true, amountMinor: true, currency: true, providerReference: true, createdAt: true, paidAt: true, tutor: person, _count: { select: { items: true } } },
      }),
      this.db.checkout.findMany({
        where: { status: "REFUND_PENDING" }, orderBy: { createdAt: "asc" }, take: 100,
        select: { id: true, number: true, amountMinor: true, currency: true, provider: true, refundReason: true, createdAt: true, user: person },
      }),
    ]);
    const total = (rows: { currency: string; amountMinor: number }[]) => {
      const sums = new Map<string, number>();
      for (const row of rows) sums.set(row.currency, (sums.get(row.currency) ?? 0) + row.amountMinor);
      return [...sums].map(([currency, amountMinor]) => ({ currency, amountMinor }));
    };
    const isReady = (row: (typeof unpaid)[number]) => row.createdAt <= before && row.booking?.dispute?.status !== "OPEN";
    return {
      escrow: { upcoming: money(held), packages: money(packages), waiting: total(unpaid.filter((row) => !isReady(row))), ready: total(unpaid.filter(isReady)) },
      escrowHours, payouts, refunds,
    };
  }

  /** Collects every tutor's available balance into payouts that still need approval. */
  @Post("payouts/run")
  async runPayouts(@CurrentUser() admin: AuthenticatedUser) {
    const result = await this.wallet.createAll();
    await this.log(admin, "payout.batch_created", "Payout", "batch", result);
    return result;
  }

  @Get("payouts/:id/account")
  async account(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    const payout = await this.db.payout.findUnique({ where: { id }, select: { tutorId: true, tutor: { select: { payoutAccount: true } } } });
    const account = payout?.tutor.payoutAccount;
    if (!payout || !account) throw new NotFoundException();
    const iban = decryptIban(account.iban, payout.tutorId);
    await this.log(admin, "payout.account_viewed", "Payout", id);
    return { holder: account.holder, bank: account.bank, iban };
  }

  @Patch("payouts/:id")
  async payout(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: PayoutDto) {
    const reference = dto.reference?.trim();
    if (dto.action === "paid" && !reference) throw new ConflictException("Enter the bank transfer reference");
    await this.db.$transaction(async (tx) => {
      const change =
        dto.action === "approve" ? { from: ["PENDING" as const], data: { status: "PROCESSING" as const } }
          : dto.action === "paid" ? { from: ["PROCESSING" as const], data: { status: "PAID" as const, paidAt: new Date(), providerReference: reference } }
            : { from: ["PENDING" as const, "PROCESSING" as const], data: { status: "CANCELLED" as const } };
      const done = await tx.payout.updateMany({ where: { id, status: { in: change.from } }, data: change.data });
      if (!done.count) throw new ConflictException("This payout has already changed");
      // The lessons return to the tutor's available balance.
      if (dto.action === "cancel") await tx.payoutItem.deleteMany({ where: { payoutId: id } });
      await tx.auditLog.create({ data: { actorId: admin.id, action: "payout." + dto.action, resourceType: "Payout", resourceId: id, metadata: reference ? { reference } : undefined } });
    }).catch((error) => {
      if (error?.code === "P2002") throw new ConflictException("This transfer reference was already used");
      throw error;
    });
    return { ok: true };
  }

  // --- Disputes ---
  @Get("disputes")
  listDisputes(@Query() query: DisputeQuery) {
    return this.disputes.list(query.status ?? "OPEN");
  }

  @Patch("disputes/:id")
  decide(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: DecisionDto) {
    return this.disputes.decide(admin, id, dto.refund, dto.resolution);
  }

  // --- Settings, plans, coupons, subjects ---
  @Get("settings")
  async readSettings() {
    const [settings, plans, coupons, subjects] = await Promise.all([
      this.settings.get(),
      this.db.plan.findMany({ orderBy: [{ isActive: "desc" }, { priceMinor: "asc" }] }),
      this.db.coupon.findMany({ orderBy: [{ isActive: "desc" }, { createdAt: "desc" }], include: { _count: { select: { checkouts: { where: { status: "PAID" } } } } } }),
      this.db.subject.findMany({ orderBy: { nameEn: "asc" }, include: { _count: { select: { tutors: true } } } }),
    ]);
    return { settings, plans, coupons, subjects, currencies: CURRENCIES, provider: this.payments.provider?.name ?? null, storage: !!filesDir() };
  }

  @Put("settings")
  async saveSettings(@CurrentUser() admin: AuthenticatedUser, @Body() dto: SettingsDto) {
    if (dto.paymentsEnabled && !this.payments.provider) throw new ConflictException({ message: "Add the payment provider key on the server first", code: "NO_PROVIDER" });
    const patch = Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined));
    const saved = await this.settings.save(patch);
    await this.log(admin, "settings.updated", "Settings", "platform", patch);
    return saved;
  }

  @Post("plans")
  async addPlan(@CurrentUser() admin: AuthenticatedUser, @Body() { price, ...dto }: PlanDto) {
    const plan = await this.db.plan.create({ data: { ...dto, priceMinor: price * 100 } });
    await this.log(admin, "plan.created", "Plan", plan.id, { price, currency: dto.currency, days: dto.days });
    return plan;
  }
  /** Periods already sold keep their own length, so changing a plan affects new purchases only. */
  @Put("plans/:id")
  async savePlan(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() { price, ...dto }: PlanDto) {
    if (!(await this.db.plan.updateMany({ where: { id }, data: { ...dto, priceMinor: price * 100 } })).count) throw new NotFoundException();
    await this.log(admin, "plan.updated", "Plan", id, { price, currency: dto.currency, days: dto.days });
    return { ok: true };
  }
  @Patch("plans/:id")
  async togglePlan(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ActiveDto) {
    if (!(await this.db.plan.updateMany({ where: { id }, data: dto })).count) throw new NotFoundException();
    await this.log(admin, "plan.updated", "Plan", id, dto);
    return { ok: true };
  }

  @Post("coupons")
  async addCoupon(@CurrentUser() admin: AuthenticatedUser, @Body() dto: CouponDto) {
    const code = dto.code.toUpperCase();
    if (await this.db.coupon.count({ where: { code } })) throw new ConflictException("This code already exists");
    const coupon = await this.db.coupon.create({ data: { ...dto, code, expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null } });
    await this.log(admin, "coupon.created", "Coupon", coupon.id, { code, percent: dto.percent });
    return coupon;
  }
  @Patch("coupons/:id")
  async toggleCoupon(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ActiveDto) {
    if (!(await this.db.coupon.updateMany({ where: { id }, data: dto })).count) throw new NotFoundException();
    await this.log(admin, "coupon.updated", "Coupon", id, dto);
    return { ok: true };
  }

  @Post("subjects")
  async addSubject(@CurrentUser() admin: AuthenticatedUser, @Body() dto: SubjectDto) {
    const data = { nameAr: dto.nameAr.trim(), nameEn: dto.nameEn.trim() };
    if (await this.db.subject.count({ where: { nameAr: data.nameAr } })) throw new ConflictException("This subject already exists");
    const subject = await this.db.subject.create({ data });
    await this.log(admin, "subject.created", "Subject", subject.id, data);
    return subject;
  }
  @Patch("subjects/:id")
  async toggleSubject(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ActiveDto) {
    if (!(await this.db.subject.updateMany({ where: { id }, data: dto })).count) throw new NotFoundException();
    await this.log(admin, "subject.updated", "Subject", id, dto);
    return { ok: true };
  }
}
