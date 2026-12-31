import { localTime, startOfDay, validTimeZone } from "./regional";

const day = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
describe("regional time", () => {
  it("finds local midnight on both sides of UTC", () => {
    expect(startOfDay(day(2026, 12, 21), "Asia/Riyadh").toISOString()).toBe("2026-12-20T21:00:00.000Z");
    expect(startOfDay(day(2026, 12, 21), "America/New_York").toISOString()).toBe("2026-12-21T05:00:00.000Z");
  });
  it("uses the first existing minute when daylight saving skips midnight", () => {
    // Cairo moves from 00:00 to 01:00 on 24 April 2026.
    const start = startOfDay(day(2026, 4, 24), "Africa/Cairo");
    expect(start.toISOString()).toBe("2026-04-23T22:00:00.000Z");
    expect(localTime(start, "Africa/Cairo")).toEqual({ day: day(2026, 4, 24), minute: 60 });
  });
  it("accepts IANA zones only", () => {
    for (const zone of ["Africa/Cairo", "Asia/Riyadh", "UTC", "America/Argentina/Buenos_Aires"]) expect(validTimeZone(zone)).toBe(true);
    for (const zone of ["", "Mars/Base", "+03:00", 3, null, "Asia/Riyadh "]) expect(validTimeZone(zone)).toBe(false);
  });
});
