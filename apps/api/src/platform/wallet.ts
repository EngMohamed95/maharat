import { BadRequestException, Body, ConflictException, Controller, Get, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit, Post, Put } from "@nestjs/common";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { Length, Matches } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { DEFAULT_TIME_ZONE, localTime } from "../common/regional";
import type { Booking, Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "./settings";

type Tx = Prisma.TransactionClient;
type Money = { currency: string; amountMinor: number };

/** Books the split of a completed paid lesson. Nothing is written for free lessons. */
export async function recordEarnings(tx: Tx, booking: Pick<Booking, "id" | "currency" | "tutorEarningsMinor" | "platformFeeMinor">) {
  const rows = [
    { account: "TUTOR_PAYABLE" as const, amountMinor: booking.tutorEarningsMinor, description: "Tutor share of a completed lesson" },
    { account: "PLATFORM_REVENUE" as const, amountMinor: booking.platformFeeMinor, description: "Platform commission" },
  ].filter((row) => row.amountMinor > 0);
  if (rows.length)
    await tx.ledgerEntry.createMany({ data: rows.map((row) => ({ ...row, bookingId: booking.id, currency: booking.currency, direction: "CREDIT" as const })) });
}

function encryptionKey() {
  const secret = process.env.LESSON_LINK_KEY;
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) throw new ConflictException("Bank details cannot be stored until LESSON_LINK_KEY is set");
  return Buffer.from(hkdfSync("sha256", Buffer.from(secret, "hex"), "", "maharat-iban-v1", 32));
}
export function encryptIban(iban: string, tutorId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv).setAAD(Buffer.from(tutorId));
  const data = Buffer.concat([cipher.update(iban), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}
export function decryptIban(value: string, tutorId: string) {
  const raw = Buffer.from(value, "base64");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), raw.subarray(0, 12)).setAAD(Buffer.from(tutorId));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString();
}
export function validIban(iban: string) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  return rest === 1;
}

function sum(rows: Money[]) {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.amountMinor);
  return [...totals].map(([currency, amountMinor]) => ({ currency, amountMinor }));
}

@Injectable()
export class WalletService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger("Wallet");
  private timer?: NodeJS.Timeout;
  constructor(private readonly db: PrismaService, private readonly settings: SettingsService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.weekly().catch((e) => this.logger.warn("Weekly payouts failed: " + String(e))), 3600_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Earned money not yet in a payout. An open or upheld dispute keeps its lesson out of the balance. */
  private unpaid(tx: Tx, tutorId: string) {
    return tx.ledgerEntry.findMany({
      where: {
        account: "TUTOR_PAYABLE", direction: "CREDIT", payoutItem: null,
        booking: { tutorId, OR: [{ dispute: null }, { dispute: { status: { not: "REFUNDED" } } }] },
      },
      select: { id: true, bookingId: true, amountMinor: true, currency: true, createdAt: true, booking: { select: { dispute: { select: { status: true } } } } },
      orderBy: { createdAt: "asc" },
    });
  }

  private ready(rows: Awaited<ReturnType<WalletService["unpaid"]>>, escrowHours: number) {
    const before = Date.now() - escrowHours * 3600_000;
    return rows.filter((row) => +row.createdAt <= before && row.booking?.dispute?.status !== "OPEN");
  }

  async view(tutorId: string) {
    const rules = await this.settings.get();
    const [entries, upcoming, payouts, account] = await Promise.all([
      this.unpaid(this.db, tutorId),
      this.db.booking.findMany({ where: { tutorId, status: "CONFIRMED", tutorEarningsMinor: { gt: 0 } }, select: { currency: true, tutorEarningsMinor: true } }),
      this.db.payout.findMany({ where: { tutorId }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, status: true, amountMinor: true, currency: true, providerReference: true, createdAt: true, paidAt: true } }),
      this.db.payoutAccount.findUnique({ where: { tutorId }, select: { holder: true, bank: true, last4: true } }),
    ]);
    const ready = new Set(this.ready(entries, rules.escrowHours));
    return {
      available: sum([...ready]),
      pending: sum(entries.filter((row) => !ready.has(row))),
      upcoming: sum(upcoming.map((row) => ({ currency: row.currency, amountMinor: row.tutorEarningsMinor }))),
      payouts, account, escrowHours: rules.escrowHours, minPayoutMinor: rules.minPayoutMinor,
    };
  }

  /** One payout per currency. The unique ledger entry on PayoutItem makes paying a lesson twice impossible. */
  async createPayouts(tutorId: string) {
    const rules = await this.settings.get();
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM \`User\` WHERE id = ${tutorId} FOR UPDATE`;
      if (!(await tx.payoutAccount.findUnique({ where: { tutorId }, select: { tutorId: true } }))) throw new ConflictException("Add your bank account first");
      const ready = this.ready(await this.unpaid(tx, tutorId), rules.escrowHours);
      const created: string[] = [];
      for (const total of sum(ready)) {
        if (total.amountMinor < rules.minPayoutMinor) continue;
        const rows = ready.filter((row) => row.currency === total.currency);
        const payout = await tx.payout.create({
          data: {
            tutorId, ...total, periodStart: rows[0].createdAt, periodEnd: new Date(),
            items: { create: rows.map((row) => ({ bookingId: row.bookingId!, ledgerEntryId: row.id, amountMinor: row.amountMinor })) },
          },
        });
        created.push(payout.id);
      }
      if (created.length)
        await tx.auditLog.create({ data: { actorId: tutorId, action: "payout.requested", resourceType: "User", resourceId: tutorId, metadata: { payouts: created } } });
      return created;
    }, { isolationLevel: "ReadCommitted" });
  }

  /** Creates payouts for every tutor with enough available money. */
  async createAll() {
    const tutors = await this.db.payoutAccount.findMany({ where: { tutor: { status: "ACTIVE" } }, select: { tutorId: true } });
    let created = 0;
    for (const { tutorId } of tutors) {
      try {
        created += (await this.createPayouts(tutorId)).length;
      } catch (error) {
        this.logger.warn("Payout for " + tutorId + " failed: " + String(error));
      }
    }
    return { created };
  }

  async weekly() {
    const { payoutWeekday } = await this.settings.get();
    if (payoutWeekday >= 0 && localTime(new Date(), DEFAULT_TIME_ZONE).day.getUTCDay() === payoutWeekday) await this.createAll();
  }
}

class AccountDto {
  @Length(3, 120) @Matches(/\S.*\S/) holder!: string;
  @Length(2, 120) @Matches(/\S.*\S/) bank!: string;
  @Length(15, 50) iban!: string;
}

@Roles("TUTOR")
@Controller("wallet")
export class WalletController {
  constructor(private readonly db: PrismaService, private readonly wallet: WalletService) {}

  @Get()
  view(@CurrentUser() user: AuthenticatedUser) {
    return this.wallet.view(user.id);
  }

  @Put("account")
  async account(@CurrentUser() user: AuthenticatedUser, @Body() dto: AccountDto) {
    const iban = dto.iban.replace(/\s/g, "").toUpperCase();
    if (!validIban(iban)) throw new BadRequestException("Invalid IBAN");
    const data = { holder: dto.holder.trim(), bank: dto.bank.trim(), iban: encryptIban(iban, user.id), last4: iban.slice(-4) };
    await this.db.$transaction([
      this.db.payoutAccount.upsert({ where: { tutorId: user.id }, create: { tutorId: user.id, ...data }, update: data }),
      this.db.auditLog.create({ data: { actorId: user.id, action: "payout.account_changed", resourceType: "User", resourceId: user.id, metadata: { last4: data.last4 } } }),
    ]);
    return { ok: true };
  }

  @Post("payouts")
  async request(@CurrentUser() user: AuthenticatedUser) {
    const created = await this.wallet.createPayouts(user.id);
    if (!created.length) throw new ConflictException("The available balance is below the minimum payout");
    return { created: created.length };
  }
}
