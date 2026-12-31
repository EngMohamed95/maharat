import { Body, Controller, Get, Post, Req, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { CurrentUser, Public } from "./auth.decorators";
import type { AuthenticatedUser } from "./auth.types";
import { RegisterDto, ResetPasswordDto, SignupCodeDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get("csrf")
  csrf(@Res({ passthrough: true }) response: Response) {
    return { csrfToken: this.auth.setCsrfCookie(response) };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("login")
  login(@Body() dto: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.auth.login(dto, request, response);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("register/code")
  registerCode(@Body() dto: SignupCodeDto) {
    return this.auth.sendSignupCode(dto.email);
  }

  @Public()
  // Guessing is capped per code; mistyped codes must not lock out others sharing an address.
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("register")
  register(@Body() dto: RegisterDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    return this.auth.register(dto, request, response);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post("forgot-password")
  forgotPassword(@Body() dto: SignupCodeDto) {
    return this.auth.sendResetCode(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post("reset-password")
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user: { id: user.id, displayName: user.displayName, email: user.email, roles: user.roles } };
  }

  @Post("logout")
  logout(@CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) response: Response) {
    return this.auth.logout(user.sessionId, response);
  }
}

