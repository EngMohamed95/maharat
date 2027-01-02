import { openSlots } from "./availability";
import { BadRequestException, NotFoundException, Param, ParseUUIDPipe, Controller, Get, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "../auth/auth.decorators";
import { TutorProfileStatus } from "../generated/prisma/enums";
import { packagePrice } from "../platform/market";
import { SettingsService, subscribedNow } from "../platform/settings";
import { PrismaService } from "../prisma/prisma.service";

@ApiTags("tutors")
@Controller("tutors")
export class TutorsController {
  constructor(private readonly prisma: PrismaService, private readonly settings: SettingsService) {}

  @Public()
  @Get()
  async list(@Query("language") language?: string) {
    const rules = await this.settings.get();
    const rows = await this.prisma.tutorProfile.findMany({
      where: {
        status: TutorProfileStatus.APPROVED, user: { status: "ACTIVE", ...(rules.subscriptionRequired ? subscribedNow() : {}) },
        ...(language ? { languages: { some: { language: { code: language } } } } : {}),
      },
      select: {
        id: true,
        userId: true,
        slug: true,
        headline: true,
        biography: true,
        currency: true,
        hourlyRateMinor: true,
        averageRating: true,
        reviewCount: true,
        user: { select: { displayName: true, avatar:true, courses:{where:{kind:"PRIVATE"},orderBy:{createdAt:"asc"},select:{id:true,title:true,description:true}},
          offer: { select: { trialEnabled: true, trialMinutes: true, trialPriceMinor: true, introVideoUrl: true, introVideoStatus: true } },
          subjects: { where: { subject: { isActive: true } }, select: { subject: { select: { id: true, nameAr: true, nameEn: true } } } },
          packages: { where: { isActive: true }, orderBy: { lessons: "asc" }, select: { id: true, lessons: true, minutes: true, discountPercent: true } },
          tutorApplications: { orderBy: { createdAt: "desc" }, take: 1, select: { documents: { where: { status: "VERIFIED" }, select: { documentType: true } } } },
        } },
        languages: { select: { proficiency: true, isNative: true, language: { select: { code: true, nameAr: true, nameEn: true } } } },
      },
      orderBy: [{ averageRating: "desc" }, { createdAt: "asc" }],
    });
    return rows.map(({ hourlyRateMinor, user: { offer, subjects, packages, tutorApplications, ...user }, ...tutor }) => {
      const proofs = tutorApplications.flatMap((row) => row.documents.map((document) => document.documentType));
      return {
        ...tutor, user, subjects: subjects.map((row) => row.subject),
        introVideoUrl: offer?.introVideoStatus === "VERIFIED" ? offer.introVideoUrl : null,
        identityVerified: proofs.includes("IDENTITY"), certified: proofs.includes("CERTIFICATE"),
        // Prices stay hidden while lessons are free of charge.
        pricing: rules.paymentsEnabled ? {
          hourlyRateMinor,
          trial: offer?.trialEnabled ? { minutes: Math.min(offer.trialMinutes, rules.trialMaxMinutes), priceMinor: offer.trialPriceMinor } : null,
          packages: packages.map((pack) => ({ ...pack, priceMinor: packagePrice(hourlyRateMinor, pack) })).filter((pack) => pack.priceMinor > 0),
        } : null,
      };
    });
  }
  @Public()
  @Get(":id/slots")
  async slots(@Param("id", ParseUUIDPipe) id: string, @Query("duration") duration = "60") {
    if (!["30", "60", "90"].includes(duration)) throw new BadRequestException("Invalid duration");
    const now = Date.now();
    const range = { endsAt: { gt: new Date(now) }, startsAt: { lt: new Date(now + 15 * 86400000) } };
    const tutor = await this.prisma.tutorProfile.findFirst({
      where: { userId: id, status: "APPROVED", user: { status: "ACTIVE" } },
      select: { availabilityRules: true, availabilityExceptions: { where: range } },
    });
    if (!tutor) throw new NotFoundException();
    const busy = await this.prisma.booking.findMany({
      where: { tutorId: id, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] }, ...range },
      select: { startsAt: true, endsAt: true },
    });
    // Sessions of the tutor's live group courses are busy time too.
    const groupSessions = await this.prisma.courseSession.findMany({
      where: { course: { tutorId: id, kind: "GROUP", status: { in: ["OPEN", "STARTED"] } }, ...range },
      select: { startsAt: true, endsAt: true },
    });
    return openSlots(tutor, [...busy, ...groupSessions], now, Number(duration));
  }
}
