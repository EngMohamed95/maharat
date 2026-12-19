import { openSlots } from "./availability";
import { BadRequestException, NotFoundException, Param, ParseUUIDPipe, Controller, Get, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Public } from "../auth/auth.decorators";
import { TutorProfileStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";

@ApiTags("tutors")
@Controller("tutors")
export class TutorsController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  list(@Query("language") language?: string) {
    return this.prisma.tutorProfile.findMany({
      where: {
        status: TutorProfileStatus.APPROVED, user: { status: "ACTIVE" },
        ...(language ? { languages: { some: { language: { code: language } } } } : {}),
      },
      select: {
        id: true,
        userId: true,
        slug: true,
        headline: true,
        biography: true,
        hourlyRateMinor: true,
        currency: true,
        averageRating: true,
        reviewCount: true,
        user: { select: { displayName: true, avatar:true, courses:{where:{kind:"PRIVATE"},orderBy:{createdAt:"asc"},select:{id:true,title:true,description:true}} } },
        languages: { select: { proficiency: true, isNative: true, language: { select: { code: true, nameAr: true, nameEn: true } } } },
      },
      orderBy: [{ averageRating: "desc" }, { createdAt: "asc" }],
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
