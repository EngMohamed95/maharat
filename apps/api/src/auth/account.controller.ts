import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Patch, Post, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Throttle } from "@nestjs/throttler";
import { IsString, Length, Matches, MaxLength } from "class-validator";
import { hash, verify } from "./password";
import sharp from "sharp";
import { CurrentUser } from "./auth.decorators";
import type { AuthenticatedUser } from "./auth.types";
import { PrismaService } from "../prisma/prisma.service";

class ProfileDto {
  @Length(2,120) @Matches(/\S.*\S/) displayName!: string;
  @IsString() @MaxLength(3000) bio!: string;
}
class PasswordDto {
  @Length(8,128) currentPassword!: string;
  @Length(8,128) @Matches(/\S/) newPassword!: string;
}

@Controller("account")
export class AccountController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async profile(@CurrentUser() user: AuthenticatedUser) {
    const row = await this.db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { avatar:true, studentProfile:{select:{bio:true}}, tutorProfile:{select:{biography:true,status:true}} },
    });
    const teaching = user.roles.includes("TUTOR");
    return { id:user.id, email:user.email, displayName:user.displayName, roles:user.roles,
      applying: !teaching && row.tutorProfile?.status === "PENDING_APPROVAL",
      avatar:row.avatar, bio: (teaching ? row.tutorProfile?.biography : row.studentProfile?.bio) ?? "" };
  }

  @Patch()
  async update(@CurrentUser() user: AuthenticatedUser, @Body() dto:ProfileDto) {
    const bio=dto.bio.trim();
    const teaching=user.roles.includes("TUTOR");
    if(teaching && !bio) throw new BadRequestException();
    await this.db.user.update({
      where:{id:user.id},
      data:{
        displayName:dto.displayName.trim(),
        ...(teaching ? {tutorProfile:{update:{biography:bio}}} :
          {studentProfile:{upsert:{create:{bio},update:{bio}}}}),
      },select:{id:true},
    });
    return {ok:true};
  }

  @Post("avatar")
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @UseInterceptors(FileInterceptor("photo",{limits:{fileSize:5*1024*1024,files:1,fields:0}}))
  async photo(@CurrentUser() user:AuthenticatedUser, @UploadedFile() file?:{buffer:Buffer}) {
    if(!file?.buffer?.length) throw new BadRequestException();
    let image:Buffer;
    try {
      const input=sharp(file.buffer,{limitInputPixels:25000000});
      const meta=await input.metadata();
      if(!["jpeg","png","webp"].includes(meta.format) || (meta.pages??1)>1) throw new Error();
      image=await input.rotate().resize(256,256,{fit:"cover"}).webp({quality:80}).toBuffer();
    } catch {throw new BadRequestException("Invalid image");}
    return this.db.user.update({where:{id:user.id},data:{avatar:"data:image/webp;base64,"+image.toString("base64")},select:{avatar:true}});
  }

  @Delete("avatar")
  remove(@CurrentUser() user:AuthenticatedUser) {
    return this.db.user.update({where:{id:user.id},data:{avatar:null},select:{avatar:true}});
  }

  @Patch("password")
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async password(@CurrentUser() user:AuthenticatedUser,@Body() dto:PasswordDto) {
    const {passwordHash}=await this.db.user.findUniqueOrThrow({where:{id:user.id},select:{passwordHash:true}});
    if(!await verify(passwordHash,dto.currentPassword)) throw new ForbiddenException();
    if(dto.newPassword===dto.currentPassword) throw new BadRequestException();
    const next=await hash(dto.newPassword);
    await this.db.$transaction(async tx=>{
      const updated=await tx.user.updateMany({
        where:{id:user.id,passwordHash,status:"ACTIVE",sessions:{some:{id:user.sessionId,expiresAt:{gt:new Date()}}}},
        data:{passwordHash:next},
      });
      if(updated.count!==1) throw new ForbiddenException();
      await tx.session.deleteMany({where:{userId:user.id}});
      await tx.auditLog.create({data:{actorId:user.id,action:"user.password_changed",resourceType:"User",resourceId:user.id}});
    });
    return {ok:true};
  }
}
