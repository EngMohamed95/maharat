import { IsEnum, IsISO8601, IsOptional, IsUUID } from "class-validator";
import { BookingType } from "../../generated/prisma/enums";

export class CreateBookingDto {
  @IsUUID()
  tutorId!: string;

  @IsOptional()
  @IsUUID()
  courseId?: string;

  @IsEnum(BookingType)
  type!: BookingType;

  @IsISO8601({ strict: true })
  startsAt!: string;

  @IsISO8601({ strict: true })
  endsAt!: string;
}

