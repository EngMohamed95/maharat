import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { Throttle } from "@nestjs/throttler";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";
import { maskContacts } from "./contact-filter";
import { SettingsService } from "./settings";
import { teaches } from "./students";

class MessageDto {
  @IsString() @Matches(/\S/) @MaxLength(3000) text!: string;
}
class StartDto {
  @IsUUID() userId!: string;
}
class PageQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) after?: number;
}

const PAGE = 100;

@Roles("STUDENT", "TUTOR")
@Controller("conversations")
export class MessagesController {
  constructor(private readonly db: PrismaService, private readonly settings: SettingsService) {}

  private async thread(user: AuthenticatedUser, id: string) {
    const row = await this.db.conversation.findFirst({ where: { id, OR: [{ studentId: user.id }, { tutorId: user.id }] } });
    if (!row) throw new NotFoundException();
    return { ...row, side: row.studentId === user.id ? ("student" as const) : ("tutor" as const) };
  }

  /** While payments are off no lesson is paid, so any confirmed lesson opens contact details instead. */
  private async open(studentId: string, tutorId: string) {
    const { paymentsEnabled } = await this.settings.get();
    return !!(await this.db.booking.findFirst({
      where: { studentId, tutorId, status: { in: ["CONFIRMED", "COMPLETED"] }, ...(paymentsEnabled ? { priceMinor: { gt: 0 } } : {}) }, select: { id: true },
    }));
  }

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    const person = { select: { id: true, displayName: true, avatar: true } };
    const rows = await this.db.conversation.findMany({
      where: { OR: [{ studentId: user.id }, { tutorId: user.id }], messages: { some: {} } }, orderBy: { lastMessageAt: "desc" }, take: 100,
      include: { student: person, tutor: person, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true, senderId: true, createdAt: true } } },
    });
    return rows.map((row) => {
      const student = row.studentId === user.id;
      const [last] = row.messages;
      const readAt = student ? row.studentReadAt : row.tutorReadAt;
      return {
        id: row.id, with: student ? row.tutor : row.student, last: last.body.slice(0, 120), at: last.createdAt,
        unread: last.senderId !== user.id && (!readAt || readAt < last.createdAt),
      };
    });
  }

  /** Opens the thread with someone. Students may write to any listed tutor; tutors only to their own students. */
  @Post()
  async start(@CurrentUser() user: AuthenticatedUser, @Body() dto: StartDto) {
    const existing = await this.db.conversation.findFirst({
      where: { OR: [{ studentId: user.id, tutorId: dto.userId }, { studentId: dto.userId, tutorId: user.id }] }, select: { id: true },
    });
    if (existing) return existing;
    const asTutor = user.roles.includes("TUTOR") && (await teaches(this.db, user.id, dto.userId));
    if (!asTutor) {
      const tutor = await this.db.tutorProfile.findFirst({ where: { userId: dto.userId, status: "APPROVED", user: { status: "ACTIVE" } }, select: { id: true } });
      if (!tutor || !user.roles.includes("STUDENT") || dto.userId === user.id) throw new ForbiddenException();
    }
    const key = asTutor ? { studentId: dto.userId, tutorId: user.id } : { studentId: user.id, tutorId: dto.userId };
    return this.db.conversation.upsert({ where: { studentId_tutorId: key }, create: key, update: {}, select: { id: true } });
  }

  @Get(":id/messages")
  @Throttle({ default: { limit: 240, ttl: 60000 } })
  async read(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Query() query: PageQuery) {
    const row = await this.thread(user, id);
    const messages = await this.db.message.findMany({
      // The overlap catches a message saved a moment after its timestamp. Clients drop repeats by id.
      where: { conversationId: id, ...(query.after ? { createdAt: { gte: new Date(query.after - 5000) } } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: PAGE,
      select: { id: true, senderId: true, body: true, masked: true, createdAt: true },
    });
    if (messages.length) await this.db.conversation.update({ where: { id }, data: row.side === "student" ? { studentReadAt: new Date() } : { tutorReadAt: new Date() } });
    const person = await this.db.user.findUniqueOrThrow({ where: { id: row.side === "student" ? row.tutorId : row.studentId }, select: { id: true, displayName: true } });
    return { with: person, contactsOpen: await this.open(row.studentId, row.tutorId), messages: messages.reverse() };
  }

  @Post(":id/messages")
  @Throttle({ default: { limit: 40, ttl: 60000 } })
  async send(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: MessageDto) {
    const row = await this.thread(user, id);
    const result = (await this.open(row.studentId, row.tutorId)) ? { text: dto.text, masked: false } : maskContacts(dto.text);
    const now = new Date();
    const [message] = await this.db.$transaction([
      // Only the masked text is stored, so the original cannot leak later.
      this.db.message.create({
        data: { conversationId: id, senderId: user.id, body: result.text.trim(), masked: result.masked, createdAt: now },
        select: { id: true, senderId: true, body: true, masked: true, createdAt: true },
      }),
      this.db.conversation.update({ where: { id }, data: { lastMessageAt: now, ...(row.side === "student" ? { studentReadAt: now } : { tutorReadAt: now }) } }),
    ]);
    return message;
  }
}
