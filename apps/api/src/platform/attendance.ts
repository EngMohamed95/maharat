import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const WRITE_EVERY = 30000;

/** Records how long each participant stayed in a classroom, from the page's own polling. */
@Injectable()
export class AttendanceService {
  private readonly open = new Map<string, { id: string; at: number }>();
  constructor(private readonly db: PrismaService) {}

  async join(key: string, userId: string, place: { bookingId: string } | { courseId: string }) {
    const row = await this.db.attendance.create({ data: { userId, ...place }, select: { id: true } });
    this.open.set(key, { id: row.id, at: Date.now() });
  }

  /** Never fails the caller: a lesson must not stop because its log could not be written. */
  async seen(key: string, leaving = false) {
    const stay = this.open.get(key);
    const now = Date.now();
    if (!stay || (!leaving && now - stay.at < WRITE_EVERY)) return;
    stay.at = now;
    if (leaving) this.open.delete(key);
    // Pages closed without leaving are forgotten here.
    if (this.open.size > 1000) for (const [other, value] of this.open) if (now - value.at > 600000) this.open.delete(other);
    await this.db.attendance.updateMany({ where: { id: stay.id }, data: { lastSeenAt: new Date(now) } }).catch(() => undefined);
  }
}

/** Minutes present. Overlapping stays (a reloaded page, a second device) count once. */
export function minutesPresent(rows: { joinedAt: Date; lastSeenAt: Date }[]) {
  let total = 0;
  let until = 0;
  for (const row of [...rows].sort((a, b) => +a.joinedAt - +b.joinedAt)) {
    total += Math.max(0, +row.lastSeenAt - Math.max(until, +row.joinedAt));
    until = Math.max(until, +row.lastSeenAt);
  }
  return Math.round(total / 60000);
}
