import { mergeWeek, openSlots, scheduled } from "./availability";

const at = (hour: number) => new Date(Date.UTC(2026, 11, 21, hour));
const rule = {
  isActive: true, dayOfWeek: 1, timeZone: "Africa/Cairo", startMinute: 600, endMinute: 720,
  effectiveFrom: at(0), effectiveUntil: at(0),
};
const schedule = { availabilityRules: [rule], availabilityExceptions: [] };

describe("Tutor availability", () => {
  it("uses local dates, inclusive effective dates and the full lesson duration", () => {
    expect(scheduled(schedule, at(8), at(10))).toBe(true);
    expect(scheduled(schedule, at(7), at(9))).toBe(false);
    expect(scheduled(schedule, at(9), at(11))).toBe(false);
    expect(scheduled(schedule, at(8+168), at(10+168))).toBe(false);
  });

  it("omits busy intervals without removing adjacent slots", () => {
    expect(openSlots(schedule, [{startsAt:at(8),endsAt:at(9)}], +at(7), 60)).toEqual([at(9)]);
    expect(openSlots(schedule, [], +at(9), 60)).toEqual([]);
  });

  it("joins touching and overlapping periods within a day only", () => {
    const p = (dayOfWeek: number, startMinute: number, endMinute: number) => ({ dayOfWeek, startMinute, endMinute });
    expect(mergeWeek([p(2, 60, 120), p(1, 720, 840), p(1, 600, 720), p(1, 620, 650), p(1, 900, 960)]))
      .toEqual([p(1, 600, 840), p(1, 900, 960), p(2, 60, 120)]);
  });

  it("prioritizes blocked exceptions over extra hours", () => {
    const extra = { startsAt:at(11), endsAt:at(14), isAvailable:true };
    const block = { startsAt:at(12), endsAt:at(13), isAvailable:false };
    const changed = {...schedule, availabilityExceptions:[extra,block]};
    expect(scheduled(changed, at(11), at(12))).toBe(true);
    expect(scheduled(changed, at(11), at(13))).toBe(false);
  });
});
