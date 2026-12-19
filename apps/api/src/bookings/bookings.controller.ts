import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RoleName } from "../generated/prisma/enums";
import { BookingsService } from "./bookings.service";
import { CreateBookingDto } from "./dto/create-booking.dto";

@ApiTags("bookings")
@Controller("bookings")
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Roles(RoleName.STUDENT)
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateBookingDto) {
    return this.bookings.create(user, dto);
  }

  @Roles(RoleName.STUDENT, RoleName.TUTOR, RoleName.ADMIN)
  @Get("me")
  list(@CurrentUser() user: AuthenticatedUser,@Query("view") view?:string) {
    return this.bookings.listFor(user,view);
  }

  @Roles(RoleName.STUDENT, RoleName.TUTOR, RoleName.ADMIN)
  @Patch(":id/cancel")
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.bookings.cancel(user, id);
  }

  @Roles(RoleName.TUTOR, RoleName.ADMIN)
  @Patch(":id/complete")
  complete(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.bookings.complete(user, id);
  }
}

