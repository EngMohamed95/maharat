import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

/** Platform rules an admin can change without a deployment. Payments stay off until an admin turns them on. */
export const DEFAULTS = {
  paymentsEnabled: false,
  commissionPercent: 15,
  /** How long a slot is held while the student pays. */
  holdMinutes: 15,
  /** A completed lesson's money stays pending this long, so the student can open a dispute. */
  escrowHours: 48,
  /** Smallest payout, in hundredths of the currency. */
  minPayoutMinor: 10000,
  /** 0 (Sunday) to 6, or -1 to create payouts only on request. */
  payoutWeekday: -1,
  trialMaxMinutes: 60,
  /** Trial lessons one student may take across all tutors; 0 means no limit. */
  trialsPerStudent: 3,
  freeDays: 30,
  /** When on, only tutors with a running subscription or free month are listed and bookable. */
  subscriptionRequired: false,
};
export type Settings = typeof DEFAULTS;

@Injectable()
export class SettingsService {
  constructor(private readonly db: PrismaService) {}

  async get(): Promise<Settings> {
    const rows = await this.db.platformSetting.findMany();
    const saved = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return Object.fromEntries(
      Object.entries(DEFAULTS).map(([key, value]) => [key, typeof saved[key] === typeof value ? saved[key] : value]),
    ) as Settings;
  }

  async save(patch: Partial<Settings>) {
    await this.db.$transaction(
      Object.entries(patch).filter(([, value]) => value !== undefined).map(([key, value]) =>
        this.db.platformSetting.upsert({ where: { key }, create: { key, value: value! }, update: { value: value! } }),
      ),
    );
    return this.get();
  }
}

/** Filter for a User row: a free month or paid period covers this moment. */
export function subscribedNow(now = new Date()) {
  return {
    subscriptions: { some: { status: { in: ["TRIAL" as const, "ACTIVE" as const] }, startsAt: { lte: now }, endsAt: { gt: now } } },
  };
}
