import { HttpException, HttpStatus, Injectable, UnprocessableEntityException } from "@nestjs/common";
import { createHash, randomInt } from "node:crypto";
import { AccountMail } from "../mail/account-mail";
import { SIGNUP_CODE } from "./auth.constants";
import { PrismaService } from "../prisma/prisma.service";
import { hash, verify } from "./password";

const TTL = 10 * 60_000;
const COOLDOWN = 55_000;
const HOURLY_LIMIT = 5;
const MAX_ATTEMPTS = 5;
const ACTION = "signup.code.";
/** A code emailed for one purpose is never accepted for the other. */
export type CodePurpose = "signup" | "reset";

// AuditLog.resourceId holds 36 characters, so the address is stored as a shortened digest.
const keyFor = (email: string, purpose: CodePurpose) => createHash("sha256").update("maharat:" + purpose + ":" + email).digest("hex").slice(0, 36);
const invalid = () => new UnprocessableEntityException("Invalid or expired verification code");

/** One-time codes proving that a visitor owns an email address, for registration and password resets. Kept in AuditLog, so no table is needed. */
@Injectable()
export class SignupCodes {
  constructor(private readonly db: PrismaService, private readonly mail: AccountMail) {}

  async send(email: string, purpose: CodePurpose = "signup") {
    const now = Date.now();
    const owner = { resourceType: SIGNUP_CODE, resourceId: keyFor(email, purpose) };
    const recent = await this.db.auditLog.findMany({
      where: { ...owner, createdAt: { gt: new Date(now - 3600_000) } },
      orderBy: { createdAt: "desc" }, select: { createdAt: true },
    });
    if (recent.length >= HOURLY_LIMIT || (recent[0] && now - recent[0].createdAt.getTime() < COOLDOWN)) {
      throw new HttpException("Please wait before requesting another code", HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.db.auditLog.deleteMany({ where: { resourceType: SIGNUP_CODE, createdAt: { lt: new Date(now - 86400_000) } } });

    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const row = await this.db.auditLog.create({
      data: { ...owner, action: ACTION + 0, metadata: { hash: await hash(code) } }, select: { id: true },
    });
    try {
      await this.mail.sendCode(email, code, purpose);
    } catch (error) {
      // An undelivered code must not hold the visitor in the cooldown.
      await this.db.auditLog.deleteMany({ where: { id: row.id } });
      throw error;
    }
  }

  async check(email: string, code: string, purpose: CodePurpose = "signup") {
    const row = await this.db.auditLog.findFirst({
      where: { resourceType: SIGNUP_CODE, resourceId: keyFor(email, purpose) },
      orderBy: { createdAt: "desc" }, select: { id: true, action: true, metadata: true, createdAt: true },
    });
    if (!row || Date.now() - row.createdAt.getTime() > TTL) throw invalid();
    const attempts = Number(row.action.slice(ACTION.length));
    if (!(attempts < MAX_ATTEMPTS)) throw invalid();
    // Spend the attempt before checking, so parallel guesses cannot share one.
    const claimed = await this.db.auditLog.updateMany({
      where: { id: row.id, action: row.action }, data: { action: ACTION + (attempts + 1) },
    });
    if (claimed.count !== 1) throw invalid();
    if (!(await verify((row.metadata as { hash: string }).hash, code))) throw invalid();
  }

  async clear(email: string, purpose: CodePurpose = "signup") {
    await this.db.auditLog.deleteMany({ where: { resourceType: SIGNUP_CODE, resourceId: keyFor(email, purpose) } });
  }
}
