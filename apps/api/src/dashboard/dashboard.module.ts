import { CoursesController } from "./courses.controller";
import { Module } from "@nestjs/common";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";
import { GroupCoursesService } from "./group-courses.service";

@Module({ controllers: [DashboardController, CoursesController], providers: [DashboardService, GroupCoursesService] })
export class DashboardModule {}
