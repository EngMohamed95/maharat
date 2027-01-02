import { DEFAULTS } from "../platform/settings";
import { BookingsService } from "./bookings.service";

it("confirms a lesson with no payment even for a tutor with a previous rate", async () => {
  const start = new Date(Date.now()+3600000);
  const end = new Date(+start+3600000);
  const db = {
    tutorProfile:{findFirst:jest.fn().mockResolvedValue({
      status:"APPROVED", currency:"USD", hourlyRateMinor:7500, availabilityRules:[],
      availabilityExceptions:[{startsAt:start,endsAt:end,isAvailable:true}],
    })},
    booking:{findFirst:jest.fn(),findMany:jest.fn().mockResolvedValue([]),
      create:jest.fn().mockResolvedValue({id:"book"}),findUniqueOrThrow:jest.fn().mockResolvedValue({status:"CONFIRMED"})},
    lessonSession:{create:jest.fn()},courseSession:{findFirst:jest.fn()},studentProfile:{findUnique:jest.fn().mockResolvedValue({timeZone:"Asia/Riyadh"})},
    $queryRaw:jest.fn(),$transaction:jest.fn(),
  };
  db.$transaction.mockImplementation(fn=>fn(db));
  const service = new BookingsService(db as never, { get: async () => DEFAULTS } as never, {} as never);
  const dto = {tutorId:"t",startsAt:start.toISOString(),endsAt:end.toISOString(),type:"TRIAL" as const};
  await service.create({id:"s"} as never,dto);
  expect(db.booking.create.mock.calls[0][0].data).toMatchObject({timeZone:"Asia/Riyadh",
    status:"CONFIRMED",priceMinor:0,commissionBasisPoints:0,platformFeeMinor:0,tutorEarningsMinor:0,
  });
  expect(db.lessonSession.create).toHaveBeenCalledWith({data:{bookingId:"book",status:"SCHEDULED"}});
  db.booking.findMany.mockResolvedValue([{id:"book",courseId:null,status:"CONFIRMED"}]);
  await service.create({id:"s"} as never,dto);
  expect(db.booking.create).toHaveBeenCalledTimes(1);
});
