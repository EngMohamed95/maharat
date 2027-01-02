import { Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from "@nestjs/common";
import { IsInt, IsISO8601, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";

/** Who counts as a tutor's student: anyone with a lesson, a package or a seat in a group course. */
function studentOf(tutorId: string) {
  return {
    OR: [
      { studentBookings: { some: { tutorId, status: { in: ["CONFIRMED" as const, "COMPLETED" as const] } } } },
      { boughtPackages: { some: { tutorId, status: "ACTIVE" as const } } },
      { enrollments: { some: { status: "ACTIVE" as const, course: { tutorId } } } },
    ],
  };
}
export async function teaches(db: Pick<PrismaService, "user">, tutorId: string, studentId: string) {
  return !!(await db.user.findFirst({ where: { id: studentId, ...studentOf(tutorId) }, select: { id: true } }));
}

class NoteDto {
  @IsString() @Matches(/\S/) @MaxLength(4000) body!: string;
}
class AssignmentDto {
  @Length(2, 160) @Matches(/\S.*\S/) title!: string;
  @IsString() @MaxLength(8000) instructions!: string;
  @IsOptional() @IsISO8601({ strict: true }) dueAt?: string;
}
class AnswerDto {
  @IsString() @MaxLength(8000) answer!: string;
  @IsOptional() @IsUUID() fileId?: string;
}
class GradeDto {
  @ValidateIf((dto: GradeDto) => dto.grade !== null) @IsInt() @Min(0) @Max(100) grade!: number | null;
  @IsString() @MaxLength(4000) feedback!: string;
}

@Controller("students")
@Roles("TUTOR")
export class StudentsController {
  constructor(private readonly db: PrismaService) {}

  private async mine(tutorId: string, studentId: string) {
    if (!(await teaches(this.db, tutorId, studentId))) throw new NotFoundException();
  }

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    const now = new Date();
    const rows = await this.db.user.findMany({
      where: studentOf(user.id), orderBy: { displayName: "asc" }, take: 500,
      select: {
        id: true, displayName: true, avatar: true,
        studentBookings: { where: { tutorId: user.id, status: { in: ["CONFIRMED", "COMPLETED"] } }, select: { status: true, startsAt: true }, orderBy: { startsAt: "asc" } },
        boughtPackages: { where: { tutorId: user.id, status: "ACTIVE" }, select: { lessonsLeft: true } },
        enrollments: { where: { status: "ACTIVE", course: { tutorId: user.id } }, select: { course: { select: { title: true } } } },
      },
    });
    return rows.map(({ studentBookings, boughtPackages, enrollments, ...student }) => ({
      ...student,
      completed: studentBookings.filter((row) => row.status === "COMPLETED").length,
      next: studentBookings.find((row) => row.status === "CONFIRMED" && row.startsAt > now)?.startsAt ?? null,
      packageLessons: boughtPackages.reduce((total, row) => total + row.lessonsLeft, 0),
      courses: enrollments.map((row) => row.course.title),
    }));
  }

  @Get(":id")
  async one(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.mine(user.id, id);
    const key = { tutorId: user.id, studentId: id };
    const [student, lessons, notes, assignments, files, packages] = await Promise.all([
      this.db.user.findUniqueOrThrow({ where: { id }, select: { id: true, displayName: true, avatar: true, createdAt: true } }),
      this.db.booking.findMany({ where: { ...key, status: { in: ["CONFIRMED", "COMPLETED"] } }, orderBy: { startsAt: "desc" }, take: 100, select: { id: true, startsAt: true, endsAt: true, status: true, type: true, priceMinor: true, lessonSession: { select: { tutorNotes: true } } } }),
      this.db.studentNote.findMany({ where: key, orderBy: { createdAt: "desc" }, take: 200, select: { id: true, body: true, createdAt: true } }),
      this.db.assignment.findMany({ where: key, orderBy: { createdAt: "desc" }, take: 200 }),
      this.db.storedFile.findMany({ where: { ownerId: user.id, studentId: id, purpose: "LIBRARY" }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, mime: true, size: true, createdAt: true } }),
      this.db.studentPackage.findMany({ where: { ...key, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, select: { id: true, lessonsLeft: true, lessonsTotal: true, minutes: true } }),
    ]);
    return { student, lessons, notes, assignments, files, packages };
  }

  /** Notes are private to the tutor. */
  @Post(":id/notes")
  async note(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: NoteDto) {
    await this.mine(user.id, id);
    return this.db.studentNote.create({ data: { tutorId: user.id, studentId: id, body: dto.body.trim() }, select: { id: true, body: true, createdAt: true } });
  }

  @Delete("notes/:id")
  async removeNote(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    if (!(await this.db.studentNote.deleteMany({ where: { id, tutorId: user.id } })).count) throw new NotFoundException();
    return { ok: true };
  }

  @Post(":id/assignments")
  async assign(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AssignmentDto) {
    await this.mine(user.id, id);
    return this.db.assignment.create({
      data: { tutorId: user.id, studentId: id, title: dto.title.trim(), instructions: dto.instructions.trim(), dueAt: dto.dueAt ? new Date(dto.dueAt) : null },
    });
  }

  @Patch("assignments/:id/grade")
  async grade(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: GradeDto) {
    const graded = await this.db.assignment.updateMany({ where: { id, tutorId: user.id, submittedAt: { not: null } }, data: { grade: dto.grade, feedback: dto.feedback.trim() || null } });
    if (!graded.count) throw new ConflictException("Nothing has been submitted yet");
    return { ok: true };
  }

  @Delete("assignments/:id")
  async removeAssignment(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    if (!(await this.db.assignment.deleteMany({ where: { id, tutorId: user.id } })).count) throw new NotFoundException();
    return { ok: true };
  }
}

@Controller("learning")
@Roles("STUDENT")
export class LearningController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async mine(@CurrentUser() user: AuthenticatedUser) {
    const tutor = { select: { id: true, displayName: true } };
    const [assignments, files] = await Promise.all([
      this.db.assignment.findMany({ where: { studentId: user.id }, orderBy: { createdAt: "desc" }, take: 200, include: { tutor } }),
      this.db.storedFile.findMany({
        where: { studentId: user.id, purpose: "LIBRARY" }, orderBy: { createdAt: "desc" }, take: 200,
        select: { id: true, name: true, mime: true, size: true, createdAt: true, owner: { select: { id: true, displayName: true } } },
      }),
    ]);
    return { assignments, files };
  }

  /** A graded answer is final. Until then the student may replace it. */
  @Post("assignments/:id/answer")
  async answer(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: AnswerDto) {
    if (!dto.answer.trim() && !dto.fileId) throw new ConflictException("Write an answer or attach a file");
    if (dto.fileId && !(await this.db.storedFile.findFirst({ where: { id: dto.fileId, ownerId: user.id, purpose: "ANSWER" }, select: { id: true } }))) throw new ForbiddenException();
    const saved = await this.db.assignment.updateMany({
      where: { id, studentId: user.id, grade: null, feedback: null }, data: { answer: dto.answer.trim(), answerFileId: dto.fileId ?? null, submittedAt: new Date() },
    });
    if (!saved.count) throw new ConflictException("This assignment has already been graded");
    return { ok: true };
  }
}
