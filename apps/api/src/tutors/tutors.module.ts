import { Module } from "@nestjs/common";
import { TutorSettingsController } from "./tutor-settings.controller";
import { TutorsController } from "./tutors.controller";

@Module({ controllers: [TutorsController, TutorSettingsController] })
export class TutorsModule {}
