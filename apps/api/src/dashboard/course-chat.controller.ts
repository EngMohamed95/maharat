import { freeSeat } from "./free-seat";
import { Body, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import { IsIn, IsString, Matches, MaxLength } from "class-validator";
import { randomUUID } from "node:crypto";
import { CurrentUser, Public, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";

class MessageBody {
  @IsString() @Matches(/\S/) @MaxLength(1000) text!: string;
}
class DemoBody extends MessageBody {
  @IsIn(["student","tutor"]) side!: "student"|"tutor";
}

type Message = { id:string; author:string; name:string; tutor:boolean; text:string; at:number };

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
  constructor(private db:PrismaService, private rooms:ChatRooms) {}

  private async check(id:string,user:AuthenticatedUser) {
    const course=await this.db.course.findUnique({
      where:{id},
      select:{kind:true,status:true,tutorId:true,priceMinor:true,enrollments:{
        where:{studentId:user.id},
        select:{status:true,refundedAt:true,cancelledAt:true,priceMinor:true,paidAt:true,paymentReference:true},
      }},
    });
    if(!course || course.kind!=="GROUP" || !["OPEN","STARTED"].includes(course.status)) throw new NotFoundException();
    if(course.tutorId===user.id) return true;
    const seat=course.enrollments[0];
    if(!seat || seat.status!=="ACTIVE" || seat.refundedAt || seat.cancelledAt) throw new NotFoundException();
    const free=freeSeat(course.priceMinor, seat);
    const paid=course.priceMinor!==null && course.priceMinor>0 && seat.priceMinor===course.priceMinor &&
      seat.paidAt.getTime()<=Date.now() && (process.env.NODE_ENV==="development" || !/^mock/i.test(seat.paymentReference));
    if(!free && !paid) throw new NotFoundException();
    return false;
  }

  @Get()
  async list(@Param("id",ParseUUIDPipe) id:string,@CurrentUser() user:AuthenticatedUser) {
    await this.check(id,user);
    return this.rooms.read(id);
  }

  @Post()
  async send(@Param("id",ParseUUIDPipe) id:string,@CurrentUser() user:AuthenticatedUser,@Body() body:MessageBody) {
    const tutor=await this.check(id,user);
    return this.rooms.send(id,user.id,user.displayName,tutor,body.text);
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
