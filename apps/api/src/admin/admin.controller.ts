import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, Matches } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ApplicationStatus, BookingStatus, RoleName, UserStatus } from "../generated/prisma/enums";
import { AdminService } from "./admin.service";

export class ListApplicationsQuery {
  @IsOptional()
  @IsEnum(ApplicationStatus)
  status?: ApplicationStatus;
}

export class ReviewApplicationDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class PageQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}

export class ActivityQuery extends PageQuery {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  action?: string;
}

export class ListUsersQuery extends PageQuery {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;

  @IsOptional()
  @IsEnum(RoleName)
  role?: RoleName;

  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
}

export class ListBookingsQuery extends PageQuery {
  @IsOptional()
  @IsEnum(BookingStatus)
  status?: BookingStatus;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class VerifyAdminDto {
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  adminPassword!: string;
}

export class ResetPasswordDto extends VerifyAdminDto {

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/\S/)
  newPassword!: string;
}

export class UserStatusDto {
  @IsIn([UserStatus.ACTIVE, UserStatus.SUSPENDED])
  status!: typeof UserStatus.ACTIVE | typeof UserStatus.SUSPENDED;
}

@ApiTags("admin")
@Roles(RoleName.ADMIN)
@Controller("admin")
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get("tutor-applications")
  listApplications(@Query() query: ListApplicationsQuery) {
    return this.admin.listApplications(query.status ?? ApplicationStatus.SUBMITTED);
  }

  @Patch("tutor-applications/:id/approve")
  approve(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReviewApplicationDto) {
    return this.admin.decide(user, id, "approve", dto.notes);
  }

  @Patch("tutor-applications/:id/reject")
  reject(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ReviewApplicationDto) {
    return this.admin.decide(user, id, "reject", dto.notes);
  }

  @Get("activity")
  activity(@Query() query: ActivityQuery) {
    return this.admin.activity(query.page, query.pageSize, query.action);
  }

  @Get("users")
  users(@Query() query: ListUsersQuery) {
    return this.admin.listUsers(query);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Patch("users/:id/password")
  resetPassword(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: ResetPasswordDto) {
    return this.admin.resetPassword(admin, id, dto.adminPassword, dto.newPassword);
  }

  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Delete("users/:id")
  deleteAccount(@CurrentUser() admin: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: VerifyAdminDto) {
    return this.admin.deleteAccount(admin, id, dto.adminPassword);
  }

  @Patch("users/:id/status")
  setUserStatus(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UserStatusDto) {
    return this.admin.setUserStatus(user, id, dto.status);
  }

  @Get("bookings")
  bookings(@Query() query: ListBookingsQuery) {
    return this.admin.listBookings(query);
  }
}
