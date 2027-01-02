import { registerDecorator } from "class-validator";

export const DEFAULT_TIME_ZONE = "Africa/Cairo";

/** Prices are stored in hundredths, so only currencies with two decimals are offered. */
export const CURRENCIES = ["SAR", "EGP", "AED", "QAR", "USD", "EUR", "GBP"];

export function validTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 64 || !/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function IsTimeZone() {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: "isTimeZone",
      target: target.constructor,
      propertyName,
      validator: { validate: validTimeZone, defaultMessage: () => propertyName + " must be an IANA time zone" },
    });
}

const formats = new Map<string, Intl.DateTimeFormat>();
/** Calendar date (as UTC midnight) and minute of the day shown by a clock in the zone. */
export function localTime(date: Date, timeZone: string) {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23",
    });
    formats.set(timeZone, format);
  }
  const parts = Object.fromEntries(format.formatToParts(date).map((p) => [p.type, Number(p.value)]));
  return { day: new Date(Date.UTC(parts.year, parts.month - 1, parts.day)), minute: parts.hour * 60 + parts.minute };
}

/**
 * First instant of a calendar day in the zone. Found by search instead of offset arithmetic because
 * some zones (Cairo included) start daylight saving at midnight, so 00:00 may not exist.
 */
export function startOfDay(day: Date, timeZone: string) {
  let low = Math.floor(+day / 60000) - 15 * 60;
  let high = low + 30 * 60;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (localTime(new Date(middle * 60000), timeZone).day >= day) high = middle;
    else low = middle + 1;
  }
  return new Date(low * 60000);
}
