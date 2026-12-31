import { AccountMail, queuedEmail } from "../mail/account-mail";
import { ConflictException, ForbiddenException, Injectable, UnauthorizedException, UnprocessableEntityException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash, randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { RegisterDto, ResetPasswordDto } from "./dto/register.dto";
import { hash, verify } from "./password";
import { UserStatus } from "../generated/prisma/enums";
import { PrismaService } from "../prisma/prisma.service";
import { CSRF_COOKIE, SESSION_COOKIE } from "./auth.constants";
import { LoginDto } from "./dto/login.dto";
import { SignupCodes } from "./signup-code";
import { DEFAULT_TIME_ZONE } from "../common/regional";

/** Bump when the terms, privacy or refund pages change in substance. */
export const TERMS_VERSION = "2026-12-31";

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService, private readonly mail: AccountMail, private readonly codes: SignupCodes) {}

  setCsrfCookie(response: Response) {
    const token = randomBytes(24).toString("base64url");
    response.cookie(CSRF_COOKIE, token, this.cookieOptions(false, 24 * 60 * 60 * 1000));
    return token;
  }

  async sendSignupCode(address: string) {
    const email = address.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException("البريد الإلكتروني مسجّل بالفعل");
    }
    await this.codes.send(email);
    return { ok: true };
  }

  async register(dto: RegisterDto, request: Request, response: Response) {
    const email = dto.email.trim().toLowerCase();
    await this.codes.check(email, dto.code);
    const now = new Date();
    const timeZone = dto.timeZone ?? DEFAULT_TIME_ZONE;
    const passwordHash = await hash(dto.password);
    const applying = dto.kind === "tutor";
    try {
      await this.prisma.user.create({
        data: {
          email, emailVerifiedAt: now, displayName: dto.displayName.trim(), passwordHash,
          auditLogs: { create: [
            queuedEmail(applying ? "submitted" : "student"),
            { action: "user.terms_accepted", resourceType: "User", metadata: { version: TERMS_VERSION } },
          ] },
          roles: { create: { role: { connect: { name: "STUDENT" } } } },
          studentProfile: { create: { timeZone } },
          ...(applying ? {
            tutorApplications: { create: { status: "SUBMITTED", submittedAt: now } },
            tutorProfile: { create: {
              slug: randomBytes(16).toString("hex"), headline: dto.headline.trim(),
              biography: dto.biography.trim(), timeZone, status: "PENDING_APPROVAL",
              hourlyRateMinor: 0, currency: "USD",
              languages: { create: { language: { connect: { code: dto.language } }, proficiency: 5 } },
              availabilityRules: { create: {
                dayOfWeek: dto.day, startMinute: dto.hour * 60, endMinute: (dto.hour + 2) * 60,
                timeZone, effectiveFrom: new Date(+now - 86400000),
              } },
            } },
          } : {}),
        },
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        throw new ConflictException("البريد الإلكتروني مسجّل بالفعل");
      }
      throw error;
    }
    await this.codes.clear(email).catch(() => undefined);
    this.mail.wake();
    return this.login(dto, request, response);
  }

  /** Answers the same way whether or not the address is registered. */
  async sendResetCode(address: string) {
    this.mail.assertReady();
    const email = address.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email }, select: { status: true } });
    // Not awaited: the time taken to deliver would reveal which addresses are registered.
    if (user?.status === UserStatus.ACTIVE) void this.codes.send(email, "reset").catch(() => undefined);
    return { ok: true };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const email = dto.email.trim().toLowerCase();
    await this.codes.check(email, dto.code, "reset");
    const passwordHash = await hash(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { email }, select: { id: true, emailVerifiedAt: true } });
      // The status condition and row lock keep a suspended account closed and serialize with sign-ins.
      const updated = user && await tx.user.updateMany({
        where: { id: user.id, status: UserStatus.ACTIVE },
        data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
      });
      if (!user || updated?.count !== 1) throw new UnprocessableEntityException("Invalid or expired verification code");
      await tx.session.deleteMany({ where: { userId: user.id } });
      await tx.auditLog.create({ data: { actorId: user.id, action: "user.password_reset", resourceType: "User", resourceId: user.id } });
    });
    await this.codes.clear(email, "reset").catch(() => undefined);
    return { ok: true };
  }

  async login(dto: LoginDto, request: Request, response: Response) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { roles: { include: { role: true } } },
    });
    if (!user || user.status === UserStatus.DELETED || !(await verify(user.passwordHash, dto.password))) throw new UnauthorizedException("Invalid email or password");
    if (user.status !== UserStatus.ACTIVE) throw new ForbiddenException("This account is suspended");

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await this.prisma.$transaction(async (tx) => {
      // Serialize sign-ins with password resets so an old password cannot create a late session.
      const [current] = await tx.$queryRaw<{ passwordHash: string; status: string }[]>`
        SELECT \`passwordHash\`, status FROM \`User\` WHERE id = ${user.id} FOR UPDATE
      `;
      if (!current || current.passwordHash !== user.passwordHash || current.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException("Please sign in again");
      }
      await tx.session.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
          ipAddress: request.ip,
          userAgent: request.header("user-agent")?.slice(0, 500),
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "auth.login",
          resourceType: "User",
          resourceId: user.id,
          ipAddress: request.ip,
          userAgent: request.header("user-agent")?.slice(0, 500),
        },
      });
    });
    response.cookie(SESSION_COOKIE, token, this.cookieOptions(true, 7 * 24 * 60 * 60 * 1000));
    const csrfToken = this.setCsrfCookie(response);
    return {
      user: { id: user.id, email: user.email, displayName: user.displayName, roles: user.roles.map((entry) => entry.role.name) },
      csrfToken,
    };
  }

  async logout(sessionId: string, response: Response) {
    await this.prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
    response.clearCookie(SESSION_COOKIE, this.cookieOptions(true));
    response.clearCookie(CSRF_COOKIE, this.cookieOptions(false));
    return { success: true };
  }

  private cookieOptions(httpOnly: boolean, maxAge?: number) {
    return {
      httpOnly,
      sameSite: "lax" as const,
      secure: this.config.get("NODE_ENV") === "production",
      path: "/",
      ...(maxAge ? { maxAge } : {}),
    };
  }
}

