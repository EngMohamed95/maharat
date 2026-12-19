import { Module } from "@nestjs/common";
import { TutorsController } from "./tutors.controller";

@Module({ controllers: [TutorsController] })
export class TutorsModule {}
