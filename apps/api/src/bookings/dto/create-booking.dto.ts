import { IsEnum, IsInt, IsISO8601, IsOptional, IsString, IsUUID, MaxLength, Min } from "class-validator";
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

  /** The price the student saw, before any discount code. The booking is refused if it changed meanwhile. */
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedPriceMinor?: number;

  /** Pay with a lesson from a package the student bought. */
  @IsOptional()
  @IsUUID()
  studentPackageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  coupon?: string;
}
