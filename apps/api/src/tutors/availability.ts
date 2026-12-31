import { localTime } from "../common/regional";

type Window = { startsAt: Date; endsAt: Date };
type Schedule = {
  availabilityRules: {
    isActive: boolean; dayOfWeek: number; timeZone: string; startMinute: number; endMinute: number;
    effectiveFrom: Date; effectiveUntil: Date | null;
  }[];
  availabilityExceptions: (Window & { isAvailable: boolean })[];
};

export function scheduled(schedule: Schedule, start: Date, end: Date) {
  const changes = schedule.availabilityExceptions.filter(e => e.startsAt < end && e.endsAt > start);
  if (changes.some(e => !e.isAvailable)) return false;
  if (changes.some(e => e.startsAt <= start && e.endsAt >= end)) return true;
  return schedule.availabilityRules.some(rule => {
    if (!rule.isActive) return false;
    const { day, minute } = localTime(start, rule.timeZone);
    if (day.getUTCDay() !== rule.dayOfWeek || day < rule.effectiveFrom ||
        (rule.effectiveUntil && day > rule.effectiveUntil) || minute < rule.startMinute) return false;
    const last = localTime(new Date(end.getTime() - 1), rule.timeZone);
    return +last.day === +day && last.minute < rule.endMinute && last.minute >= minute;
  });
}

export function openSlots(schedule: Schedule, busy: Window[], now: number, minutes: number) {
  const step = 30 * 60000;
  const slots: Date[] = [];
  for (let t = (Math.floor(now / step) + 1) * step; t < now + 14 * 86400000; t += step) {
    const start = new Date(t);
    const end = new Date(t + minutes * 60000);
    if (scheduled(schedule, start, end) && !busy.some(b => b.startsAt < end && b.endsAt > start)) slots.push(start);
  }
  return slots;
}

type Period = { dayOfWeek: number; startMinute: number; endMinute: number };
/** Joins overlapping and touching periods, so one lesson can span 10–12 and 12–14. */
export function mergeWeek(periods: Period[]) {
  const merged: Period[] = [];
  for (const { dayOfWeek, startMinute, endMinute } of [...periods].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startMinute - b.startMinute)) {
    const last = merged.at(-1);
    if (last?.dayOfWeek === dayOfWeek && startMinute <= last.endMinute) last.endMinute = Math.max(last.endMinute, endMinute);
    else merged.push({ dayOfWeek, startMinute, endMinute });
  }
  return merged;
}
