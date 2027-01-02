import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Put, ServiceUnavailableException } from "@nestjs/common";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from "class-validator";
import { CurrentUser, Public, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CURRENCIES } from "../common/regional";
import { PrismaService } from "../prisma/prisma.service";
import { PaymentsService } from "./payments";
import { SettingsService, subscribedNow } from "./settings";

const DAY = 86400000;

/** Accepts YouTube and Vimeo links only and returns the embeddable address. */
export function introVideo(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, "");
  const youtube =
    host === "youtu.be" ? url.pathname.slice(1)
      : host === "youtube.com" || host === "youtube-nocookie.com"
        ? (url.searchParams.get("v") ?? /^\/(?:embed|shorts)\/([^/]+)/.exec(url.pathname)?.[1])
        : undefined;
  if (youtube && /^[\w-]{11}$/.test(youtube)) return "https://www.youtube-nocookie.com/embed/" + youtube;
  const vimeo = host === "vimeo.com" ? /^\/(\d+)$/.exec(url.pathname)?.[1] : host === "player.vimeo.com" ? /^\/video\/(\d+)$/.exec(url.pathname)?.[1] : undefined;
  return vimeo ? "https://player.vimeo.com/video/" + vimeo : null;
}

export function packagePrice(hourlyRateMinor: number, pack: { lessons: number; minutes: number; discountPercent: number }) {
  const full = Math.round((hourlyRateMinor * pack.minutes) / 60) * pack.lessons;
  // Rounded to a whole number per lesson, so the lessons always add up to the price paid.
  return Math.floor((full * (100 - pack.discountPercent)) / 100 / pack.lessons) * pack.lessons;
}

class OfferDto {
  @IsInt() @Min(0) @Max(100000) hourlyRate!: number;
  @IsIn(CURRENCIES) currency!: string;
  @IsBoolean() trialEnabled!: boolean;
  @IsIn([30, 60]) trialMinutes!: number;
  @IsInt() @Min(0) @Max(100000) trialPrice!: number;
  @IsString() @MaxLength(300) introVideoUrl!: string;
  @IsArray() @ArrayMaxSize(10) @IsUUID(undefined, { each: true }) subjects!: string[];
}
class PackageDto {
  @IsInt() @Min(2) @Max(100) lessons!: number;
  @IsIn([30, 60, 90]) minutes!: number;
  @IsInt() @Min(0) @Max(90) discountPercent!: number;
}
class BuyDto {
  @IsOptional() @IsString() @MaxLength(40) coupon?: string;
  @IsOptional() @IsInt() @Min(0) expectedPriceMinor?: number;
}

@Injectable()
export class MarketService {
  constructor(private readonly db: PrismaService, private readonly settings: SettingsService, private readonly payments: PaymentsService) {}

  async buyPackage(student: AuthenticatedUser, id: string, dto: BuyDto) {
    const rules = await this.settings.get();
    if (!rules.paymentsEnabled) throw new ServiceUnavailableException("Payments are not available");
    const pack = await this.db.lessonPackage.findFirst({
      where: { id, isActive: true, tutor: { status: "ACTIVE", tutorProfile: { status: "APPROVED" }, ...(rules.subscriptionRequired ? subscribedNow() : {}) } },
      include: { tutor: { select: { displayName: true, tutorProfile: { select: { hourlyRateMinor: true, currency: true } } } } },
    });
    if (!pack) throw new NotFoundException();
    if (pack.tutorId === student.id) throw new BadRequestException("You cannot buy your own package");
    const { hourlyRateMinor, currency } = pack.tutor.tutorProfile!;
    const priceMinor = packagePrice(hourlyRateMinor, pack);
    if (!priceMinor) throw new ConflictException("This package has no price yet");
    if (dto.expectedPriceMinor !== undefined && dto.expectedPriceMinor !== priceMinor) throw new ConflictException("The package price changed");
    return this.db.$transaction(async (tx) => {
      const bought = await tx.studentPackage.create({
        data: {
          studentId: student.id, tutorId: pack.tutorId, lessonsTotal: pack.lessons, lessonsLeft: pack.lessons, minutes: pack.minutes,
          priceMinor, currency, commissionBasisPoints: rules.commissionPercent * 100,
        },
      });
      const checkout = await this.payments.createCheckout(tx, {
        userId: student.id, purpose: "PACKAGE", targetId: bought.id, listMinor: priceMinor, currency, minutes: 60, coupon: dto.coupon,
        description: `${pack.lessons} lessons with ${pack.tutor.displayName}`,
      });
      return { checkoutId: checkout.id };
    }, { isolationLevel: "ReadCommitted" });
  }

  async startFree(tutorId: string) {
    const { freeDays } = await this.settings.get();
    if (!freeDays) throw new ConflictException("There is no free period");
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${tutorId} FOR UPDATE`;
      if (await tx.subscription.count({ where: { tutorId, status: { in: ["TRIAL", "ACTIVE"] } } })) throw new ConflictException("The free month is for new tutors only");
      const startsAt = new Date();
      await tx.subscription.create({ data: { tutorId, status: "TRIAL", days: freeDays, startsAt, endsAt: new Date(+startsAt + freeDays * DAY) } });
      return { ok: true };
    }, { isolationLevel: "ReadCommitted" });
  }

  async subscribe(tutorId: string, planId: string, coupon?: string) {
    const plan = await this.db.plan.findFirst({ where: { id: planId, isActive: true } });
    if (!plan) throw new NotFoundException();
    return this.db.$transaction(async (tx) => {
      const row = await tx.subscription.create({ data: { tutorId, planId, status: "PENDING", days: plan.days } });
      const checkout = await this.payments.createCheckout(tx, {
        userId: tutorId, purpose: "SUBSCRIPTION", targetId: row.id, listMinor: plan.priceMinor, currency: plan.currency, minutes: 60, coupon, description: plan.nameEn,
      });
      return { checkoutId: checkout.id };
    }, { isolationLevel: "ReadCommitted" });
  }
}

@Controller("market")
export class MarketController {
  constructor(private readonly db: PrismaService, private readonly settings: SettingsService, private readonly market: MarketService) {}

  @Public()
  @Get()
  async info() {
    const [rules, subjects] = await Promise.all([
      this.settings.get(),
      this.db.subject.findMany({ where: { isActive: true }, orderBy: { nameEn: "asc" }, select: { id: true, nameAr: true, nameEn: true } }),
    ]);
    return { paymentsEnabled: rules.paymentsEnabled, subscriptionRequired: rules.subscriptionRequired, freeDays: rules.freeDays, trialMaxMinutes: rules.trialMaxMinutes, subjects };
  }

  @Roles("TUTOR")
  @Get("offer")
  async offer(@CurrentUser() user: AuthenticatedUser) {
    const [profile, offer, subjects, packages] = await Promise.all([
      this.db.tutorProfile.findUnique({ where: { userId: user.id }, select: { hourlyRateMinor: true, currency: true } }),
      this.db.tutorOffer.findUnique({ where: { tutorId: user.id } }),
      this.db.tutorSubject.findMany({ where: { tutorId: user.id }, select: { subjectId: true } }),
      this.db.lessonPackage.findMany({ where: { tutorId: user.id, isActive: true }, orderBy: { lessons: "asc" } }),
    ]);
    if (!profile) throw new NotFoundException();
    return {
      hourlyRate: Math.round(profile.hourlyRateMinor / 100), currency: profile.currency, currencies: CURRENCIES,
      trialEnabled: offer?.trialEnabled ?? false, trialMinutes: offer?.trialMinutes ?? 30, trialPrice: Math.round((offer?.trialPriceMinor ?? 0) / 100),
      introVideoUrl: offer?.introVideoUrl ?? "", introVideoStatus: offer?.introVideoStatus ?? null,
      subjects: subjects.map((row) => row.subjectId),
      packages: packages.map((pack) => ({ ...pack, priceMinor: packagePrice(profile.hourlyRateMinor, pack) })),
    };
  }

  @Roles("TUTOR")
  @Put("offer")
  async saveOffer(@CurrentUser() user: AuthenticatedUser, @Body() dto: OfferDto) {
    const video = dto.introVideoUrl.trim() ? introVideo(dto.introVideoUrl) : null;
    if (dto.introVideoUrl.trim() && !video) throw new BadRequestException("Use a YouTube or Vimeo link");
    const subjects = await this.db.subject.findMany({ where: { id: { in: dto.subjects }, isActive: true }, select: { id: true } });
    await this.db.$transaction(async (tx) => {
      const updated = await tx.tutorProfile.updateMany({ where: { userId: user.id }, data: { hourlyRateMinor: dto.hourlyRate * 100, currency: dto.currency, updatedAt: new Date() } });
      if (!updated.count) throw new NotFoundException();
      const old = await tx.tutorOffer.findUnique({ where: { tutorId: user.id }, select: { introVideoUrl: true } });
      const data = {
        trialEnabled: dto.trialEnabled, trialMinutes: dto.trialMinutes, trialPriceMinor: dto.trialPrice * 100, introVideoUrl: video,
        // A changed video is reviewed again before students see it.
        ...(old?.introVideoUrl !== video ? { introVideoStatus: "PENDING" as const } : {}),
      };
      await tx.tutorOffer.upsert({ where: { tutorId: user.id }, create: { tutorId: user.id, ...data }, update: data });
      await tx.tutorSubject.deleteMany({ where: { tutorId: user.id } });
      await tx.tutorSubject.createMany({ data: subjects.map(({ id }) => ({ tutorId: user.id, subjectId: id })) });
      await tx.auditLog.create({ data: { actorId: user.id, action: "tutor.offer_updated", resourceType: "User", resourceId: user.id, metadata: { hourlyRate: dto.hourlyRate, currency: dto.currency } } });
    });
    return { ok: true };
  }

  @Roles("TUTOR")
  @Post("packages")
  async addPackage(@CurrentUser() user: AuthenticatedUser, @Body() dto: PackageDto) {
    if ((await this.db.lessonPackage.count({ where: { tutorId: user.id, isActive: true } })) >= 10) throw new ConflictException("Too many packages");
    return this.db.lessonPackage.create({ data: { tutorId: user.id, ...dto }, select: { id: true } });
  }

  /** Packages already bought keep their own copy of the terms. */
  @Roles("TUTOR")
  @Delete("packages/:id")
  async removePackage(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    const removed = await this.db.lessonPackage.updateMany({ where: { id, tutorId: user.id, isActive: true }, data: { isActive: false } });
    if (!removed.count) throw new NotFoundException();
    return { ok: true };
  }

  @Roles("STUDENT")
  @Post("packages/:id/buy")
  buy(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: BuyDto) {
    return this.market.buyPackage(user, id, dto);
  }

  @Roles("STUDENT")
  @Get("my-packages")
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.db.studentPackage.findMany({
      where: { studentId: user.id, status: "ACTIVE" }, orderBy: { createdAt: "desc" },
      select: { id: true, tutorId: true, lessonsTotal: true, lessonsLeft: true, minutes: true, priceMinor: true, currency: true, createdAt: true, tutor: { select: { displayName: true } } },
    });
  }

  @Roles("TUTOR")
  @Get("subscription")
  async subscription(@CurrentUser() user: AuthenticatedUser) {
    const [rules, periods, plans] = await Promise.all([
      this.settings.get(),
      this.db.subscription.findMany({ where: { tutorId: user.id, status: { in: ["TRIAL", "ACTIVE"] } }, orderBy: { endsAt: "desc" }, include: { plan: { select: { nameAr: true, nameEn: true } } } }),
      this.db.plan.findMany({ where: { isActive: true }, orderBy: { priceMinor: "asc" } }),
    ]);
    const now = new Date();
    return {
      required: rules.subscriptionRequired, freeDays: periods.length ? 0 : rules.freeDays, paymentsEnabled: rules.paymentsEnabled, plans,
      current: periods.find((row) => row.startsAt! <= now && row.endsAt! > now) ?? null,
      paidUntil: periods[0] && periods[0].endsAt! > now ? periods[0].endsAt : null,
    };
  }

  @Roles("TUTOR")
  @Post("subscription/free")
  free(@CurrentUser() user: AuthenticatedUser) {
    return this.market.startFree(user.id);
  }

  @Roles("TUTOR")
  @Post("subscription/:planId")
  async subscribe(@CurrentUser() user: AuthenticatedUser, @Param("planId", ParseUUIDPipe) planId: string, @Body() dto: BuyDto) {
    if (!(await this.settings.get()).paymentsEnabled) throw new ServiceUnavailableException("Payments are not available");
    return this.market.subscribe(user.id, planId, dto.coupon);
  }
}
