import { canEnter, LessonsController } from "./lessons.controller";

import { issueLink, readLink, paid } from "./lesson-access";
import { randomBytes } from "node:crypto";

const payment={status:"CAPTURED",capturedAt:new Date(),provider:"fixture",currency:"USD",amountMinor:3000,refunds:[]};
const receipt={priceMinor:3000,currency:"USD",payments:[payment]};
const oldKey=process.env.LESSON_LINK_KEY;
beforeAll(()=>{process.env.LESSON_LINK_KEY=randomBytes(32).toString("hex");});
afterAll(()=>{if(oldKey) process.env.LESSON_LINK_KEY=oldKey; else delete process.env.LESSON_LINK_KEY;});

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

describe("Lesson reminders",()=>{
  it.each([["student","Tutor"],["tutor","Student"]])("limits results to the %s's confirmed classes", async (id,name)=>{
    const findMany=jest.fn().mockResolvedValue([{
      ...receipt,id:"lesson", studentId:"student", student:{displayName:"Student"}, tutor:{displayName:"Tutor"},
      startsAt:new Date(100), endsAt:new Date(200), course:{title:"Physics"},
    }]);
    const controller=new LessonsController({booking:{findMany}} as never);
    const result=await controller.reminders({id,email:"",displayName:"",roles:[],sessionId:""});
    expect(findMany.mock.calls[0][0].where).toEqual({
      OR:[{studentId:id},{tutorId:id}], status:"CONFIRMED",
      startsAt:{lte:new Date(result.now+60000)}, endsAt:{gt:new Date(result.now)},
    });
    expect(result.lessons).toEqual([{token:expect.stringMatching(/^v1_/),id:"lesson",name,title:"Physics",start:100,end:200}]);
  });
});

describe("Personal classroom links",()=>{
  const user={id:"student",email:"",displayName:"",roles:[],sessionId:""};
  const end=new Date(Date.now()+600000);
  it("rejects a different account, an edited link, a raw id and an expired link",()=>{
    const token=issueLink("booking",user.id,end)!;
    expect(readLink(token,user.id)).toBe("booking");
    expect(()=>readLink(token,"stranger")).toThrow();
    expect(()=>readLink(token+"x",user.id)).toThrow();
    expect(()=>readLink("booking",user.id)).toThrow();
    expect(()=>readLink(issueLink("booking",user.id,new Date(0))!,user.id)).toThrow();
  });
  it("requires matching, captured, non-refunded payment",()=>{
    expect(paid(receipt)).toBe(true);
    expect(paid({...receipt,payments:[]})).toBe(false);
    for(const patch of [{status:"PENDING"},{status:"REFUNDED"},{currency:"EUR"},{amountMinor:1},{capturedAt:null},{refunds:[{id:"r"}]},{provider:"DEVELOPMENT_MOCK"}]){
      expect(paid({...receipt,payments:[{...payment,...patch}]})).toBe(false);
    }
  });
  it("checks payment again after admission and rejects unauthorized access",async()=>{
    const booking={...receipt,status:"CONFIRMED",startsAt:new Date(),endsAt:end,studentId:user.id};
    const findFirst=jest.fn().mockResolvedValue(booking);
    const controller=new LessonsController({booking:{findFirst},auditLog:{create:jest.fn()}} as never);
    const token=issueLink("booking",user.id,end)!;
    await expect(controller.join({...user,id:"other"},token,"key")).rejects.toThrow();
    await expect(controller.join(user,"booking","key")).rejects.toThrow();
    expect(findFirst).not.toHaveBeenCalled();
    await expect(controller.join(user,token,"key")).resolves.toEqual({side:"student"});
    findFirst.mockResolvedValue({...booking,payments:[]});
    await expect(controller.join(user,token,"key")).rejects.toThrow();
    findFirst.mockResolvedValue({...booking,payments:[{...payment,status:"REFUNDED"}]});
    await expect(controller.poll(user,token,"key")).rejects.toThrow();
    await expect(controller.signal(user,token,"key",{to:"x",sdp:"test"})).rejects.toThrow();
  });
});
