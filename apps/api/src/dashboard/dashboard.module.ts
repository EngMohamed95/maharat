import { ChatRooms, CourseChatController, CourseMessages, DemoChatController } from "./course-chat.controller";
import { CoursesController } from "./courses.controller";
import { Module } from "@nestjs/common";
import { DashboardController } from "./dashboard.controller";
import { DashboardService } from "./dashboard.service";
import { GroupCoursesService } from "./group-courses.service";

@Module({ controllers: [DashboardController, CoursesController, CourseChatController, DemoChatController], providers: [ChatRooms, CourseMessages, DashboardService, GroupCoursesService] })
export class DashboardModule {}
