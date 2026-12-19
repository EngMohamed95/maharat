import { LessonsController } from "./lessons.controller";
import { Module } from "@nestjs/common";
import { BookingsController } from "./bookings.controller";
import { BookingsService } from "./bookings.service";

@Module({ controllers: [BookingsController, LessonsController], providers: [BookingsService] })
export class BookingsModule {}

