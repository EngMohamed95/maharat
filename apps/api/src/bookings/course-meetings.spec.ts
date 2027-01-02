import { CourseMeetings } from "./course-meetings";
import { LessonsController } from "./lessons.controller";
const user=(id:string)=>({id,displayName:id,email:"",sessionId:id,roles:[]});

it("reserves the tutor seat, routes all 435 pairs privately and replaces only the rejoining participant",()=>{
  const m=new CourseMeetings();
  const ids=Array.from({length:29},(_,n)=>String(n));
  const keys:string[]=ids.map(id=>m.join("c",user(id),false).key);
  expect(()=>m.join("c",user("extra"),false)).toThrow("Meeting full");
  ids.push("t");keys.push(m.join("c",user("t"),true).key);
  for(let i=0;i<30;i++) for(let j=0;j<30;j++) if(i!==j)
    m.signal("c",ids[i],keys[i],{to:keys[j],sdp:i+"-"+j});
  for(let i=0;i<30;i++) {
    const list=m.poll("c",ids[i],keys[i]);
    expect(list).toHaveLength(29);
    for(const peer of list) expect(peer.sdp).toBe(keys.indexOf(peer.key)+"-"+i);
  }
  expect(()=>m.poll("other","0",keys[0])).toThrow();
  expect(()=>m.poll("c","0",keys[1])).toThrow();
  try { m.poll("other","0",keys[0]); } catch (e) { expect((e as {status:number}).status).toBe(410); }
  const replacement=m.join("c",user("0"),false);
  expect(()=>m.poll("c","0",keys[0])).toThrow("Joined elsewhere");
  m.leave("c","0",keys[0]);
  expect(m.poll("c","0",replacement.key)).toHaveLength(29);
  m.leave("c","0",replacement.key);
  expect(m.poll("c","1",keys[1])).toHaveLength(28);
});
it("allows two enrolled students, rejects outsiders, and revokes access on cancellation",async()=>{
  const active={status:"ACTIVE",displayName:"Name"};
  const course={title:"course",kind:"GROUP",status:"STARTED",tutorId:"t",tutor:active,
    sessions:[{endsAt:new Date(Date.now()+60000)}],
    enrollments:["a","b"].map(studentId=>({studentId,student:active,cancelledAt:null,refundedAt:null}))};
  const db={course:{findUnique:jest.fn().mockResolvedValue(course)},auditLog:{create:jest.fn()}};
  const c=new LessonsController(db as never,{join:jest.fn(),seen:jest.fn()} as never);
  const {key}=await c.enterMeeting(user("t"),"c");
  await c.enterMeeting(user("a"),"c");await c.enterMeeting(user("b"),"c");
  expect(await c.peers(user("t"),"c",key)).toHaveLength(2);
  await expect(c.enterMeeting(user("x"),"c")).rejects.toThrow();
  course.status="CANCELLED";
  await expect(c.peers(user("t"),"c",key)).rejects.toThrow();
});
