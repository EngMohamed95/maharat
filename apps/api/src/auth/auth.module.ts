import { SignupCodes } from "./signup-code";
import { AccountController } from "./account.controller";
import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";

@Module({ controllers: [AuthController, AccountController], providers: [SignupCodes, AuthService] })
export class AuthModule {}
