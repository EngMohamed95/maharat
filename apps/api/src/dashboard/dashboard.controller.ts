import { Controller, Get, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RoleName } from "../generated/prisma/enums";
import { DashboardService } from "./dashboard.service";

@ApiTags("dashboard")
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Roles(RoleName.STUDENT, RoleName.TUTOR, RoleName.ADMIN)
  @Get("summary")
  summary(@CurrentUser() user: AuthenticatedUser, @Query("view") view?:string) {
    return this.dashboard.summary(user,view);
  }
}
