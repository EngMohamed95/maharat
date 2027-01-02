import { Global, Module } from "@nestjs/common";
import { AttendanceService } from "./attendance";
import { DisputesController, DisputesService } from "./disputes";
import { FilesController, VerificationController } from "./files";
import { MarketController, MarketService } from "./market";
import { MessagesController } from "./messages";
import { paymentProvider } from "./payment-provider";
import { PaymentsController, PaymentsService, PROVIDER } from "./payments";
import { PlatformAdminController } from "./platform-admin";
import { LessonToolsController, SummaryService } from "./recordings";
import { SettingsService } from "./settings";
import { LearningController, StudentsController } from "./students";
import { WalletController, WalletService } from "./wallet";

@Global()
@Module({
  controllers: [
    MarketController, WalletController, PaymentsController, MessagesController, StudentsController, LearningController,
    FilesController, VerificationController, DisputesController, LessonToolsController, PlatformAdminController,
  ],
  providers: [
    { provide: PROVIDER, useFactory: () => paymentProvider() },
    SettingsService, PaymentsService, WalletService, MarketService, DisputesService, AttendanceService, SummaryService,
  ],
  exports: [SettingsService, PaymentsService, AttendanceService],
})
export class PlatformModule {}
