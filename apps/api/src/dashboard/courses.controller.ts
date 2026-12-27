import { MEETING_LIMIT } from "../bookings/course-meetings";
import { BadRequestException, Body, ConflictException, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsIn, IsInt, IsBoolean, IsISO8601, IsOptional, IsString, Length, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from "class-validator";
import { CurrentUser, Public, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";
import { GroupCoursesService } from "./group-courses.service";

class EnrollmentDto {
  @IsOptional() @IsBoolean() acceptOverlap?: boolean;
}

class SessionDto {
  @IsISO8601({ strict: true }) startsAt!: string;
  @IsISO8601({ strict: true }) endsAt!: string;
}

class CourseDto {
  @Length(2,120) @Matches(/\S.*\S/) title!:string;
  @IsString() @MaxLength(1000) description!:string;
  /** PRIVATE (default): a label for one-to-one bookings. GROUP: instant or scheduled sessions with limited seats. */
  @IsOptional() @IsIn(["PRIVATE","GROUP"]) kind?: "PRIVATE"|"GROUP";
  @ValidateIf((dto:CourseDto)=>dto.kind==="GROUP") @IsInt() @Min(2) @Max(MEETING_LIMIT-1) capacity?: number;
  @IsOptional() @IsBoolean() startNow?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(10_000_000) priceMinor?: number;
  @ValidateIf((dto:CourseDto)=>dto.kind==="GROUP") @ArrayMinSize(1) @ArrayMaxSize(60) @ValidateNested({each:true}) @Type(()=>SessionDto) sessions?: SessionDto[];
}

const groupFields = {
  id:true,title:true,description:true,kind:true,status:true,capacity:true,priceMinor:true,currency:true,
  startedAt:true,cancelledAt:true,cancellationReason:true,
  sessions:{orderBy:{startsAt:"asc"},select:{id:true,startsAt:true,endsAt:true}},
} as const;

@Controller("courses")
export class CoursesController {
  constructor(private readonly db:PrismaService, private readonly groups:GroupCoursesService) {}

  @Roles("TUTOR")
  @Post()
  async create(@CurrentUser() user:AuthenticatedUser,@Body() dto:CourseDto) {
    const title=dto.title.trim();
    if(title.length<2) throw new BadRequestException();
    try {
      if(dto.kind==="GROUP") {
        return await this.groups.create(user,{title,description:dto.description.trim(),capacity:dto.capacity!,startNow:dto.startNow,sessions:dto.sessions!});
      }
      return await this.db.course.create({
        data:{tutorId:user.id,title,description:dto.description.trim()},
        select:{id:true,title:true,description:true},
      });
    } catch(error) {
      if(error && typeof error==="object" && "code" in error && error.code==="P2002") throw new ConflictException("A course with this title already exists");
      throw error;
    }
  }

  @Roles("TUTOR")
  @Get("teaching")
  async teaching(@CurrentUser() user:AuthenticatedUser) {
    await this.groups.expireUnstarted();
    return this.db.course.findMany({
      where:{tutorId:user.id},orderBy:{createdAt:"desc"},
      select:{...groupFields,
        bookings:{
          where:{tutorId:user.id,status:{in:["CONFIRMED","COMPLETED"]}},
          orderBy:{startsAt:"asc"},
          select:{id:true,startsAt:true,status:true,student:{select:{id:true,displayName:true}}},
        },
        enrollments:{
          where:{status:"ACTIVE"},orderBy:{createdAt:"asc"},
          select:{id:true,createdAt:true,student:{select:{id:true,displayName:true,avatar:true}}},
        },
      },
    });
  }

  @Roles("STUDENT")
  @Get("learning")
  async learning(@CurrentUser() user:AuthenticatedUser) {
    await this.groups.expireUnstarted();
    const where = {studentId:user.id,status:{in:["CONFIRMED","COMPLETED"] as ("CONFIRMED"|"COMPLETED")[]}};
    return this.db.course.findMany({
      where:{OR:[{kind:"PRIVATE",bookings:{some:where}},{kind:"GROUP",enrollments:{some:{studentId:user.id}}}]},orderBy:{title:"asc"},
      select:{...groupFields,tutorId:true,tutor:{select:{displayName:true}},
        bookings:{where,orderBy:{startsAt:"asc"},select:{id:true,startsAt:true,status:true}},
        enrollments:{where:{studentId:user.id},select:{status:true,priceMinor:true,currency:true,refundedAt:true,cancellationReason:true}},
      },
    });
  }

  /** Open group courses shown on the home page and in the student dashboard. */
  @Public()
  @Get("group")
  async openGroups() {
    await this.groups.expireUnstarted();
    const rows = await this.db.course.findMany({
      where:{kind:"GROUP",status:{in:["OPEN","STARTED"]},sessions:{every:{endsAt:{gt:new Date()}}},
        tutor:{status:"ACTIVE",tutorProfile:{status:"APPROVED"}}},
      select:{...groupFields,
        tutor:{select:{id:true,displayName:true,avatar:true,tutorProfile:{select:{headline:true}}}},
        _count:{select:{enrollments:{where:{status:"ACTIVE"}}}},
      },
    });
    const startTime = (session: unknown) => {
      if (session && typeof session === "object" && "startsAt" in session && session.startsAt instanceof Date) return session.startsAt.getTime();
      throw new Error("Invalid course session start");
    };
    return rows
      .filter((row)=>row.sessions.length && row._count.enrollments < (row.capacity ?? 0))
      .map(({_count,...row})=>({...row,priceMinor:0,seatsTaken:_count.enrollments}))
      .sort((a,b)=>startTime(a.sessions[0])-startTime(b.sessions[0]));
  }

  @Roles("STUDENT")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(":id/enroll")
  enroll(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Body() dto:EnrollmentDto) {
    return this.groups.enroll(user,id,dto?.acceptOverlap === true);
  }

  @Roles("STUDENT")
  @Post(":id/withdraw")
  withdraw(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string) {
    return this.groups.withdraw(user,id);
  }

  @Roles("TUTOR")
  @Patch(":id/start")
  start(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string) {
    return this.groups.start(user,id);
  }

  @Roles("TUTOR")
  @Patch(":id/cancel")
  cancel(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string) {
    return this.groups.cancel(user,id);
  }
}
