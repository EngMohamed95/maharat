import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { IsTimeZone, localTime, startOfDay } from "../common/regional";
import { PrismaService } from "../prisma/prisma.service";
import { mergeWeek } from "./availability";

class RuleDto {
  @IsInt() @Min(0) @Max(6) dayOfWeek!: number;
  @IsInt() @Min(0) @Max(1439) startMinute!: number;
  @IsInt() @Min(1) @Max(1440) endMinute!: number;
}
class ScheduleDto {
  @IsTimeZone() timeZone!: string;
  @IsArray() @ArrayMaxSize(70) @ValidateNested({ each: true }) @Type(() => RuleDto) rules!: RuleDto[];
}
class ProfileDto {
  @Length(5, 180) @Matches(/\S.*\S/) headline!: string;
  @IsOptional() @IsString() @MaxLength(5000) biography?: string;
}
/** Whole days off, both ends included, in the tutor's own time zone. */
class TimeOffDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
}

const DAY = 86400000;
function calendarDay(value: string) {
  const day = new Date(value + "T00:00:00Z");
  if (Number.isNaN(+day) || day.toISOString().slice(0, 10) !== value) throw new BadRequestException("Invalid date");
  return day;
}

@ApiTags("tutor settings")
@Roles("TUTOR")
@Controller("tutor-settings")
export class TutorSettingsController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async read(@CurrentUser() user: AuthenticatedUser) {
    const profile = await this.db.tutorProfile.findUnique({
      where: { userId: user.id },
      select: {
        headline: true, biography: true, timeZone: true,
        availabilityRules: {
          where: { isActive: true },
          select: { dayOfWeek: true, startMinute: true, endMinute: true, timeZone: true },
          orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
        },
        availabilityExceptions: {
          where: { isAvailable: false, endsAt: { gt: new Date() } },
          select: { id: true, startsAt: true, endsAt: true },
          orderBy: { startsAt: "asc" },
        },
      },
    });
    if (!profile) throw new NotFoundException("Tutor profile not found");
    const { availabilityRules, availabilityExceptions, ...rest } = profile;
    return {
      ...rest,
      // Rules carry their own zone. Hours are shown in it until the tutor saves a new schedule.
      timeZone: availabilityRules[0]?.timeZone ?? profile.timeZone,
      rules: availabilityRules.map(({ dayOfWeek, startMinute, endMinute }) => ({ dayOfWeek, startMinute, endMinute })),
      timeOff: availabilityExceptions,
    };
  }

  @Patch()
  async profile(@CurrentUser() user: AuthenticatedUser, @Body() dto: ProfileDto) {
    await this.lock(this.db, user.id, { headline: dto.headline.trim(), ...(dto.biography === undefined ? {} : { biography: dto.biography.trim() }) });
    return { ok: true };
  }

  /** Replaces the whole week. Lessons already booked are never moved or cancelled. */
  @Put("schedule")
  async schedule(@CurrentUser() user: AuthenticatedUser, @Body() dto: ScheduleDto) {
    if (dto.rules.some((rule) => rule.endMinute - rule.startMinute < 30)) {
      throw new BadRequestException("Each period must be at least 30 minutes long");
    }
    const rules = mergeWeek(dto.rules);
    await this.db.$transaction(async (tx) => {
      const tutorProfileId = await this.lock(tx, user.id, { timeZone: dto.timeZone });
      await tx.availabilityRule.deleteMany({ where: { tutorProfileId } });
      const effectiveFrom = new Date(Date.now() - DAY);
      await tx.availabilityRule.createMany({
        data: rules.map((rule) => ({ ...rule, tutorProfileId, timeZone: dto.timeZone, effectiveFrom })),
      });
      await tx.auditLog.create({
        data: {
          actorId: user.id, action: "tutor.schedule_updated", resourceType: "User", resourceId: user.id,
          metadata: { timeZone: dto.timeZone, periods: rules.length },
        },
      });
    });
    return { ok: true, rules };
  }

  @Post("time-off")
  async addTimeOff(@CurrentUser() user: AuthenticatedUser, @Body() dto: TimeOffDto) {
    const from = calendarDay(dto.from), to = calendarDay(dto.to);
    if (to < from || +to - +from > 365 * DAY) throw new BadRequestException("Invalid date range");
    return this.db.$transaction(async (tx) => {
      const tutorProfileId = await this.lock(tx, user.id, {});
      // The same zone the settings page displays, see read().
      const { timeZone: profileZone, availabilityRules } = await tx.tutorProfile.findUniqueOrThrow({
        where: { id: tutorProfileId },
        select: { timeZone: true, availabilityRules: { where: { isActive: true }, select: { timeZone: true }, orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }], take: 1 } },
      });
      const timeZone = availabilityRules[0]?.timeZone ?? profileZone;
      if (to < localTime(new Date(), timeZone).day) throw new BadRequestException("Time off must be in the future");
      const startsAt = startOfDay(from, timeZone), endsAt = startOfDay(new Date(+to + DAY), timeZone);
      if (await tx.availabilityException.count({ where: { tutorProfileId, isAvailable: false, endsAt: { gt: new Date() } } }) >= 50) {
        throw new BadRequestException("Too many time off periods");
      }
      const row = await tx.availabilityException.create({
        data: { tutorProfileId, startsAt, endsAt, isAvailable: false }, select: { id: true, startsAt: true, endsAt: true },
      });
      // Existing lessons stay booked, so the tutor has to be told about them.
      const bookedLessons = await tx.booking.count({
        where: { tutorId: user.id, status: { in: ["CONFIRMED", "PENDING_PAYMENT"] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
      });
      return { ...row, bookedLessons };
    });
  }

  @Delete("time-off/:id")
  async removeTimeOff(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    const removed = await this.db.availabilityException.deleteMany({ where: { id, isAvailable: false, tutorProfile: { userId: user.id } } });
    if (!removed.count) throw new NotFoundException();
    return { ok: true };
  }

  /** Updating the profile row first takes its lock, so two saves at once cannot interleave. */
  private async lock(
    tx: Pick<PrismaService, "tutorProfile">,
    userId: string,
    data: { headline?: string; biography?: string; timeZone?: string },
  ) {
    const updated = await tx.tutorProfile.updateMany({ where: { userId }, data: { ...data, updatedAt: new Date() } });
    if (updated.count !== 1) throw new NotFoundException("Tutor profile not found");
    return (await tx.tutorProfile.findUniqueOrThrow({ where: { userId }, select: { id: true } })).id;
  }
}
