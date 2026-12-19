import { canEnter } from "./lessons.controller";

describe("Classroom access window", () => {
  const start=Date.UTC(2026,11,21,12);
  const end=start+3600000;
  const lesson={startsAt:new Date(start),endsAt:new Date(end),status:"CONFIRMED"};

  it("opens ten minutes early and closes at the end",()=>{
    expect(canEnter(lesson,start-600001)).toBe(false);
    expect(canEnter(lesson,start-600000)).toBe(true);
    expect(canEnter(lesson,end-1)).toBe(true);
    expect(canEnter(lesson,end)).toBe(false);
  });

  it.each(["PENDING_PAYMENT","CANCELLED","COMPLETED","EXPIRED"])("refuses %s bookings",status=>{
    expect(canEnter({...lesson,status},start)).toBe(false);
  });
});
