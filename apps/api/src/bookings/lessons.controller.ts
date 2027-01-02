import { CourseMeetings, MeetingSignal, MEETING_LIMIT } from "./course-meetings";
import { Throttle } from "@nestjs/throttler";
import { Body, ConflictException, Controller, Delete, Get, GoneException, Query, NotFoundException, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { IsInt, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendanceService } from "../platform/attendance";
import { PrismaService } from "../prisma/prisma.service";

import { iceServers } from "./ice-servers";
import { issueLink, readLink } from "./lesson-access";
import { isUUID } from "class-validator";

type Side = "student" | "tutor";
type Peer = { key: string; seen: number; signal?: { to: string; sdp: string } };
type Room = Partial<Record<Side, Peer>>;
class Signal {
  @IsUUID() to!: string;
  @IsString() @MinLength(1) @MaxLength(48000) sdp!: string;
}
class Review {
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsString() @MaxLength(1500) comment!: string;
}
class Notes {
  @IsString() @MinLength(1) @MaxLength(4000) notes!: string;
}

export function canEnter(booking: {status:string; startsAt:Date; endsAt:Date}, now: number) {
  return booking.status === "CONFIRMED" && now >= +booking.startsAt - 600000 && now < +booking.endsAt;
}

@Roles("STUDENT", "TUTOR")
@Controller("lessons")
export class LessonsController {
  constructor(private readonly db: PrismaService, private readonly attendance: AttendanceService) {}

  // One local API process. SDP is short-lived and never written to the database.
  private readonly rooms = new Map<string,Room>();

  @Get("reminders")
  async reminders(@CurrentUser() user: AuthenticatedUser) {
    const now = Date.now();
    const bookings = await this.db.booking.findMany({
      where: {
        OR: [{studentId:user.id}, {tutorId:user.id}],
        status: "CONFIRMED", startsAt: {lte:new Date(now + 60000)}, endsAt: {gt:new Date(now)},
      },
      select: {
        id:true, startsAt:true, endsAt:true, studentId:true,
        course:{select:{title:true}},
        student:{select:{displayName:true}}, tutor:{select:{displayName:true}},
      },
      orderBy:{startsAt:"asc"},
    });
    return {now, lessons:bookings.map(b => ({
      token:issueLink(b.id,user.id,b.endsAt),
      id:b.id, start:+b.startsAt, end:+b.endsAt, title:b.course?.title ?? "درس فردي",
      name:(b.studentId === user.id ? b.tutor : b.student).displayName,
    })).filter(b=>b.token)};
  }

  @Get(":id")
  async details(@CurrentUser() user: AuthenticatedUser, @Param("id") value:string) {
    const id=isUUID(value)?value:readLink(value,user.id);
    const booking = await this.db.booking.findFirst({
      where: { id, OR:[{studentId:user.id},{tutorId:user.id}] },
      select: {
        id:true, status:true, startsAt:true, endsAt:true, type:true, priceMinor:true, currency:true,
        course:{select:{id:true,title:true}},
        student:{select:{id:true,displayName:true}}, tutor:{select:{id:true,displayName:true}},
        lessonSession:{select:{tutorNotes:true}},
        review:{select:{rating:true,comment:true}},
      },
    });
    if(!booking) throw new NotFoundException();
    const now = Date.now();
    const token=booking.status==="CONFIRMED" && +booking.endsAt>now
      ? (id===value?issueLink(id,user.id,booking.endsAt):value) : null;
    return {...booking, token, side:booking.student.id===user.id?"student":"tutor", now, canEnter:!!token && canEnter(booking,now)};
  }

  private readonly meetings = new CourseMeetings();

  /** Courses to announce to an enrolled student: started in the last 30 minutes, or with a session running now. */
  @Get("courses/started")
  @Throttle({default:{limit:240,ttl:60000}})
  async startedCourses(@CurrentUser() user:AuthenticatedUser) {
    const now=new Date();
    const rows=await this.db.course.findMany({
      where:{
        kind:"GROUP",status:"STARTED",startedAt:{not:null},tutor:{status:"ACTIVE"},
        enrollments:{some:{studentId:user.id,status:"ACTIVE",cancelledAt:null,refundedAt:null}},
        AND:[
          {sessions:{some:{endsAt:{gt:now}}}},
          {OR:[{startedAt:{gt:new Date(+now-1800000)}},{sessions:{some:{startsAt:{lte:now},endsAt:{gt:now}}}}]},
        ],
      },
      orderBy:{startedAt:"desc"},
      select:{id:true,title:true,startedAt:true,tutor:{select:{displayName:true}}},
    });
    return rows.map(({tutor,...course})=>({...course,tutor:tutor.displayName}));
  }

  @Get("course/:courseId/live")
  async live(@CurrentUser() user:AuthenticatedUser,@Param("courseId",ParseUUIDPipe) courseId:string) {
    const course=await this.db.course.findUnique({
      where:{id:courseId},
      select:{title:true,kind:true,status:true,tutorId:true,
        tutor:{select:{displayName:true,status:true}},
        sessions:{orderBy:{endsAt:"desc"},take:1,select:{endsAt:true}},
        enrollments:{where:{status:"ACTIVE",studentId:user.id},take:1,select:{studentId:true,refundedAt:true,cancelledAt:true,
          student:{select:{displayName:true,status:true}}}},
      },
    });
    const endsAt=course?.sessions[0]?.endsAt;
    const seat=course?.enrollments.find(e=>e.studentId===user.id);
    if(!course || course.kind!=="GROUP" || course.status!=="STARTED" ||
      !endsAt || +endsAt<=Date.now() || course.tutor.status!=="ACTIVE" ||
      (user.id!==course.tutorId && (!seat || seat.cancelledAt || seat.refundedAt || seat.student.status!=="ACTIVE")))
      throw new NotFoundException();
    const side:Side=user.id===course.tutorId?"tutor":"student";
    return {title:course.title,side,name:user.displayName,endsAt,limit:MEETING_LIMIT};
  }

  @Post("course/:courseId/meeting")
  async enterMeeting(@CurrentUser() user:AuthenticatedUser,@Param("courseId",ParseUUIDPipe) id:string) {
    const {side,endsAt}=await this.live(user,id);
    await this.db.auditLog.create({data:{actorId:user.id,action:"lesson.joined",resourceType:"Course",resourceId:id,metadata:{side}}});
    const joined=this.meetings.join(id,user,side==="tutor");
    await this.attendance.join(joined.key,user.id,{courseId:id});
    return {...joined,iceServers:iceServers(user.id,endsAt)};
  }

  @Get("course/:courseId/meeting/:key")
  @Throttle({default:{limit:1200,ttl:60000}})
  async peers(@CurrentUser() user:AuthenticatedUser,@Param("courseId",ParseUUIDPipe) id:string,@Param("key",ParseUUIDPipe) key:string,@Query("received") received?:string) {
    await this.live(user,id);
    const state=this.meetings.poll(id,user.id,key,typeof received==="string"?received:"");
    await this.attendance.seen(key);
    return state;
  }

  @Post("course/:courseId/meeting/:key")
  @Throttle({default:{limit:1000,ttl:60000}})
  async exchange(@CurrentUser() user:AuthenticatedUser,@Param("courseId",ParseUUIDPipe) id:string,@Param("key",ParseUUIDPipe) key:string,@Body() signal:MeetingSignal) {
    await this.live(user,id);
    return this.meetings.signal(id,user.id,key,signal);
  }

  @Delete("course/:courseId/meeting/:key")
  async exitMeeting(@CurrentUser() user:AuthenticatedUser,@Param("courseId",ParseUUIDPipe) id:string,@Param("key",ParseUUIDPipe) key:string) {
    const left=this.meetings.leave(id,user.id,key);
    await this.attendance.seen(key,true);
    return left;
  }

  private async access(id:string, user:AuthenticatedUser) {
    const booking = await this.db.booking.findFirst({
      where:{id,OR:[{studentId:user.id},{tutorId:user.id}]},
      select:{studentId:true,status:true,startsAt:true,endsAt:true},
    });
    if(!booking) throw new NotFoundException();
    if(!canEnter(booking,Date.now())) throw new ConflictException("Classroom closed");
    const side:Side = booking.studentId===user.id?"student":"tutor";
    const room = this.rooms.get(id) ?? {};
    return {room,side,other:room[side==="tutor"?"student":"tutor"],endsAt:booking.endsAt};
  }

  @Post(":id/room/:key")
  async join(@CurrentUser() user:AuthenticatedUser,@Param("id") token:string,@Param("key",ParseUUIDPipe) key:string) {
    const id=readLink(token,user.id);
    const {side, endsAt} = await this.access(id,user);
    await this.db.auditLog.create({data:{actorId:user.id,action:"lesson.joined",resourceType:"Booking",resourceId:id,metadata:{side}}});
    const room = this.rooms.get(id) ?? {};
    if(!this.rooms.has(id)) {
      this.rooms.set(id,room);
      setTimeout(()=>this.rooms.delete(id),Math.max(1,+endsAt-Date.now())).unref();
    }
    room[side]={key,seen:Date.now()};
    await this.attendance.join(key,user.id,{bookingId:id});
    return {side,iceServers:iceServers(user.id,endsAt)};
  }

  @Get(":id/room/:key")
  async poll(@CurrentUser() user:AuthenticatedUser,@Param("id") token:string,@Param("key",ParseUUIDPipe) key:string) {
    const id=readLink(token,user.id);
    const {side,room,other} = await this.access(id,user);
    const peer=room[side];
    // The room is gone (for example after a restart): the participant may simply enter again.
    if(!peer) throw new GoneException();
    if(peer.key!==key) throw new ConflictException();
    peer.seen=Date.now();
    await this.attendance.seen(key);
    if(!other || other.seen < Date.now()-20000) return {peer:null};
    return {peer:other.key,sdp:other.signal?.to===key ? other.signal.sdp : undefined};
  }

  @Post(":id/room/:key/signal")
  async signal(@CurrentUser() user:AuthenticatedUser,@Param("id") token:string,@Param("key",ParseUUIDPipe) key:string,@Body() dto:Signal) {
    const id=readLink(token,user.id);
    const {side,room,other} = await this.access(id,user);
    const peer=room[side];
    if(!peer || peer.key!==key || other?.key!==dto.to) throw new ConflictException();
    peer.signal=dto;
    return {ok:true};
  }

  @Delete(":id/room/:key")
  async leave(@CurrentUser() user:AuthenticatedUser,@Param("id") token:string,@Param("key",ParseUUIDPipe) key:string) {
    const id=readLink(token,user.id);
    const {side,room}=await this.access(id,user);
    if(room[side]?.key===key) {
      delete room[side];
      await this.attendance.seen(key,true);
    }
    return {ok:true};
  }

  @Post(":id/review")
  async review(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Body() dto:Review) {
    return this.db.$transaction(async tx=>{
      const b=await tx.booking.findFirst({where:{id,studentId:user.id,status:"COMPLETED"},select:{tutorId:true}});
      if(!b) throw new NotFoundException();
      const added=await tx.review.createMany({data:[{bookingId:id,tutorId:b.tutorId,authorId:user.id,rating:dto.rating,comment:dto.comment.trim()}],skipDuplicates:true});
      if(!added.count) throw new ConflictException();
      await tx.$queryRaw`SELECT id FROM \`TutorProfile\` WHERE \`userId\` = ${b.tutorId} FOR UPDATE`;
      const ratings=await tx.review.aggregate({where:{tutorId:b.tutorId,isVisible:true},_avg:{rating:true},_count:true});
      await tx.tutorProfile.update({where:{userId:b.tutorId},data:{averageRating:ratings._avg.rating,reviewCount:ratings._count}});
      return {ok:true};
    });
  }

  @Post(":id/notes")
  async notes(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Body() dto:Notes) {
    const result=await this.db.lessonSession.updateMany({
      where:{bookingId:id,booking:{tutorId:user.id,status:"COMPLETED"}},
      data:{tutorNotes:dto.notes.trim()},
    });
    if(!result.count) throw new NotFoundException();
    return {ok:true};
  }
}
