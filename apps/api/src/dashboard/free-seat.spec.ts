import { GroupCoursesService } from "./group-courses.service";
import { LessonsController } from "../bookings/lessons.controller";

it("publishes near-term free courses and grants a free seat on a previously priced course", async () => {
  const startsAt = new Date(Date.now()-60000);
  const endsAt = new Date(+startsAt+3600000);
  const course = {id:"c", kind:"GROUP", tutorId:"t", status:"OPEN", sessions:[{startsAt,endsAt}], capacity:2, priceMinor:5000, currency:"USD"};
  const db = {
    course:{update:jest.fn(),findMany:jest.fn().mockResolvedValue([]),findUnique:jest.fn().mockResolvedValue(course),create:jest.fn().mockResolvedValue(course)},
    booking:{findFirst:jest.fn()},courseSession:{findFirst:jest.fn()},
    tutorProfile:{findUnique:jest.fn().mockResolvedValue({status:"APPROVED",currency:"USD",user:{status:"ACTIVE"}})},
    courseEnrollment:{count:jest.fn().mockResolvedValue(0),findUnique:jest.fn(),create:jest.fn().mockResolvedValue({id:"e"})},
    auditLog:{create:jest.fn()},$queryRaw:jest.fn(),$transaction:jest.fn(),
  };
  db.$transaction.mockImplementation(fn=>fn(db));
  const groups = new GroupCoursesService(db as never);
  await groups.create({id:"t"} as never,{startNow:true,title:"Math",description:"",capacity:2,
    sessions:[{startsAt:startsAt.toISOString(),endsAt:endsAt.toISOString()}]});
  expect(db.course.create.mock.calls[0][0].data.priceMinor).toBe(0);
  expect(+db.course.create.mock.calls[0][0].data.sessions.create[0].startsAt).toBeGreaterThan(+startsAt);
  await groups.enroll({id:"s"} as never,"c");
  const seat = db.courseEnrollment.create.mock.calls[0][0].data;
  expect(seat).toMatchObject({status:"ACTIVE",priceMinor:0,tutorEarningsMinor:0,platformFeeMinor:0,paymentReference:expect.stringMatching(/^free_course_/)});
  db.courseEnrollment.count.mockResolvedValue(1);
  await groups.start({id:"t"} as never,"c");
  expect(db.course.update.mock.calls[0][0].data.status).toBe("STARTED");
  db.course.findUnique.mockResolvedValue({...course,status:"STARTED"});
  const late=await groups.enroll({id:"second"} as never,"c");
  expect(late.status).toBe("STARTED");
  expect(db.course.update).toHaveBeenCalledTimes(1);
  db.courseEnrollment.count.mockResolvedValue(2);
  await expect(groups.enroll({id:"third"} as never,"c")).rejects.toThrow("This course is full");
  db.course.findUnique.mockResolvedValue({...course,sessions:[{startsAt,endsAt:new Date(0)}]});
  await expect(groups.enroll({id:"second"} as never,"c")).rejects.toThrow("Enrolment has closed");
  const active = {status:"ACTIVE",displayName:"Name"};
  db.course.findUnique.mockResolvedValue({...course,status:"STARTED",tutor:active,enrollments:[{...seat,student:active}]});
  const rooms = new LessonsController(db as never);
  const enter = (id:string)=>rooms.live({id} as never,"c");
  await expect(enter("s")).resolves.toMatchObject({side:"student"});
  await expect(enter("t")).resolves.toMatchObject({side:"tutor"});
  await expect(enter("other")).rejects.toThrow();
  db.course.findUnique.mockResolvedValue({...course,status:"STARTED",tutor:active,enrollments:[{...seat,student:active,cancelledAt:new Date()}]});
  await expect(enter("s")).rejects.toThrow();
});
