import { Body, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from "class-validator";
import { Type } from "class-transformer";
import { randomUUID } from "node:crypto";
import { COURSE_MESSAGE } from "../auth/auth.constants";
import { CurrentUser, Public, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";

class MessageBody {
  @IsString() @Matches(/\S/) @MaxLength(1500) text!: string;
}
class DemoBody extends MessageBody {
  @IsIn(["student","tutor"]) side!: "student"|"tutor";
}

class HistoryQuery {
  /** Only messages from this time on (milliseconds), for polling. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) after?: number;
  /** The page of messages older than this one. */
  @IsOptional() @IsUUID() before?: string;
}

type Message = { id:string; author:string; name:string; tutor:boolean; text:string; at:number };

const PAGE = 100;

/**
 * Permanent course chat shared by the course page and the video classroom.
 * Kept in AuditLog, whose (resourceType, resourceId, createdAt) index fits it, so no new table is needed.
 */
@Injectable()
export class CourseMessages {
  constructor(private readonly db: PrismaService) {}

  async read(courseId: string, { after, before }: HistoryQuery): Promise<Message[]> {
    const rows = await this.db.auditLog.findMany({
      where: {
        resourceType: COURSE_MESSAGE, resourceId: courseId,
        // The overlap catches a message saved a moment later than its timestamp. Clients drop repeats by id.
        ...(after ? { createdAt: { gte: new Date(after - 5000) } } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE,
      ...(before ? { cursor: { id: before }, skip: 1 } : {}),
      select: { id: true, actorId: true, metadata: true, createdAt: true },
    });
    return rows.reverse().map((row) => this.view(row));
  }

  async send(courseId: string, user: AuthenticatedUser, tutor: boolean, text: string) {
    return this.view(await this.db.auditLog.create({
      data: {
        actorId: user.id, action: "course.message", resourceType: COURSE_MESSAGE, resourceId: courseId,
        metadata: { name: user.displayName, tutor, text: text.trim() }, createdAt: new Date(),
      },
      select: { id: true, actorId: true, metadata: true, createdAt: true },
    }));
  }

  private view(row: { id: string; actorId: string | null; metadata: unknown; createdAt: Date }): Message {
    const { name, tutor, text } = row.metadata as { name: string; tutor: boolean; text: string };
    return { id: row.id, author: row.actorId ?? "", name, tutor, text, at: +row.createdAt };
  }
}

/** Short-lived rooms for the local demo only. */
@Injectable()
export class ChatRooms {
  private rooms = new Map<string, Message[]>();

  read(key:string) {
    return this.rooms.get(key) ?? [];
  }

  send(key:string, author:string, name:string, tutor:boolean, text:string) {
    let messages=this.rooms.get(key);
    if(!messages) {
      messages=[];
      this.rooms.set(key,messages);
      const expire=()=>{
        const last=this.rooms.get(key)?.at(-1);
        const remaining=(last?.at ?? 0)+3600000-Date.now();
        if(remaining>0) setTimeout(expire,remaining).unref();
        else this.rooms.delete(key);
      };
      setTimeout(expire,3600000).unref();
    }
    const message={id:randomUUID(),author,name,tutor,text:text.trim(),at:Date.now()};
    messages.push(message);
    if(messages.length>100) messages.shift();
    return message;
  }
}

@Controller("courses/:id/chat")
@Roles("TUTOR","STUDENT")
export class CourseChatController {
  constructor(private db:PrismaService, private messages:CourseMessages) {}

  private async check(id:string,user:AuthenticatedUser) {
    const course=await this.db.course.findUnique({
      where:{id},
      select:{kind:true,status:true,tutorId:true,enrollments:{
        where:{studentId:user.id},
        select:{status:true,refundedAt:true,cancelledAt:true},
      }},
    });
    if(!course || course.kind!=="GROUP" || !["OPEN","STARTED"].includes(course.status)) throw new NotFoundException();
    if(course.tutorId===user.id) return true;
    const seat=course.enrollments[0];
    if(!seat || seat.status!=="ACTIVE" || seat.refundedAt || seat.cancelledAt) throw new NotFoundException();
    return false;
  }

  @Get()
  async list(@Param("id",ParseUUIDPipe) id:string,@CurrentUser() user:AuthenticatedUser,@Query() query:HistoryQuery) {
    await this.check(id,user);
    return this.messages.read(id,query);
  }

  @Post()
  async send(@Param("id",ParseUUIDPipe) id:string,@CurrentUser() user:AuthenticatedUser,@Body() body:MessageBody) {
    const tutor=await this.check(id,user);
    return this.messages.send(id,user,tutor,body.text);
  }
}

// Local sandbox. Demo IDs never share the namespace of real course IDs.
@Public()
@Controller("chat-demo/:id")
export class DemoChatController {
  constructor(private rooms:ChatRooms) {}

  @Get()
  list(@Param("id",ParseUUIDPipe) id:string) {
    if(process.env.NODE_ENV!=="development") throw new NotFoundException();
    return this.rooms.read("demo:"+id);
  }

  @Post()
  send(@Param("id",ParseUUIDPipe) id:string,@Body() body:DemoBody) {
    if(process.env.NODE_ENV!=="development") throw new NotFoundException();
    const tutor=body.side==="tutor";
    return this.rooms.send("demo:"+id,body.side,tutor?"المدرس":"الطالب",tutor,body.text);
  }
}
