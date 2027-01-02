import {
  BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, ParseUUIDPipe,
  Post, Query, Res, UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { Throttle } from "@nestjs/throttler";
import { IsIn, IsOptional, IsUUID } from "class-validator";
import type { Response } from "express";
import { randomUUID } from "node:crypto";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CurrentUser, Roles } from "../auth/auth.decorators";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { StoredFile } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { filesDir, folder } from "./storage";
import { teaches } from "./students";

export type Upload = { originalname: string; buffer: Buffer; size: number };
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 500;
const OFFICE: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

/** The type comes from the bytes, never from what the browser claims. */
export function detectType(name: string, data: Buffer) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  const starts = (...bytes: number[]) => bytes.every((byte, i) => data[i] === byte);
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (starts(0x50, 0x4b, 0x03, 0x04) && OFFICE[extension]) return OFFICE[extension];
  if (extension === "mp3" && (data.subarray(0, 3).toString("latin1") === "ID3" || (data[0] === 0xff && (data[1] & 0xe0) === 0xe0))) return "audio/mpeg";
  if (extension === "txt" && !data.includes(0)) return "text/plain";
  return null;
}

class UploadDto {
  @IsIn(["LIBRARY", "ANSWER", "IDENTITY", "CERTIFICATE"]) purpose!: "LIBRARY" | "ANSWER" | "IDENTITY" | "CERTIFICATE";
  @IsOptional() @IsUUID() studentId?: string;
}

@Controller("files")
export class FilesController {
  constructor(private readonly db: PrismaService) {}

  @Roles("TUTOR")
  @Get()
  library(@CurrentUser() user: AuthenticatedUser) {
    return this.db.storedFile.findMany({
      where: { ownerId: user.id, purpose: "LIBRARY" }, orderBy: { createdAt: "desc" },
      select: { id: true, name: true, mime: true, size: true, createdAt: true, student: { select: { id: true, displayName: true } } },
    });
  }

  @Post()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: MAX_BYTES, files: 1 } }))
  async upload(@CurrentUser() user: AuthenticatedUser, @UploadedFile() file: Upload | undefined, @Body() dto: UploadDto) {
    if (!file?.size) throw new BadRequestException("Choose a file");
    // Multipart names arrive as raw bytes read as Latin-1.
    const name = Buffer.from(file.originalname, "latin1").toString("utf8").replace(/[\x00-\x1f"\\/]/g, "_").slice(-200);
    const mime = detectType(name, file.buffer);
    const proof = dto.purpose === "IDENTITY" || dto.purpose === "CERTIFICATE";
    if (!mime || (proof && !/^(application\/pdf|image\/)/.test(mime))) throw new BadRequestException({ message: "This file type is not allowed", code: "FILE_TYPE" });
    if (dto.purpose === "LIBRARY") {
      if (!user.roles.includes("TUTOR")) throw new ForbiddenException();
      if (dto.studentId && !(await teaches(this.db, user.id, dto.studentId))) throw new ForbiddenException();
    } else if (dto.studentId) throw new BadRequestException();
    if (proof && !(await this.db.tutorProfile.count({ where: { userId: user.id } }))) throw new ForbiddenException();
    if ((await this.db.storedFile.count({ where: { ownerId: user.id } })) >= MAX_FILES) throw new ConflictException("You have reached the file limit");

    const id = randomUUID();
    const path = join(await folder("uploads"), id);
    await writeFile(path, file.buffer, { flag: "wx" });
    try {
      return await this.db.$transaction(async (tx) => {
        const row = await tx.storedFile.create({
          data: { id, ownerId: user.id, studentId: dto.studentId, purpose: dto.purpose, name, mime, size: file.size },
          select: { id: true, name: true, mime: true, size: true, createdAt: true },
        });
        if (proof) {
          const application =
            (await tx.tutorApplication.findFirst({ where: { applicantId: user.id }, orderBy: { createdAt: "desc" }, select: { id: true } })) ??
            (await tx.tutorApplication.create({ data: { applicantId: user.id, status: "DRAFT" }, select: { id: true } }));
          await tx.tutorDocument.create({ data: { applicationId: application.id, documentType: dto.purpose, storageKey: id } });
        }
        return row;
      });
    } catch (error) {
      await rm(path, { force: true });
      throw error;
    }
  }

  private async canRead(user: AuthenticatedUser, file: StoredFile) {
    if (file.ownerId === user.id || file.studentId === user.id) return true;
    if (file.purpose === "ANSWER") return !!(await this.db.assignment.count({ where: { answerFileId: file.id, tutorId: user.id } }));
    return ["IDENTITY", "CERTIFICATE"].includes(file.purpose) && user.roles.includes("ADMIN");
  }

  @Get(":id")
  async read(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Query("download") download: string | undefined, @Res() res: Response) {
    const file = await this.db.storedFile.findUnique({ where: { id } });
    const root = filesDir();
    if (!file || !root || !(await this.canRead(user, file))) throw new NotFoundException();
    const inline = !download && /^(application\/pdf|image\/)/.test(file.mime);
    res.setHeader("Content-Type", file.mime);
    res.setHeader("X-Content-Type-Options", "nosniff");
    // The site and API use different ports in development.
    res.setHeader("Cross-Origin-Resource-Policy", "same-site");
    res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`);
    res.sendFile(id, { root: join(root, "uploads"), cacheControl: false }, (error) => {
      if (error && !res.headersSent) res.status(404).end();
    });
  }

  @Delete(":id")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    const file = await this.db.storedFile.findFirst({ where: { id, ownerId: user.id } });
    if (!file) throw new NotFoundException();
    if (file.purpose === "ANSWER" && (await this.db.assignment.count({ where: { answerFileId: id } }))) throw new ConflictException("This file is part of an answer");
    // A reviewed document stays as evidence for the decision.
    if (await this.db.tutorDocument.count({ where: { storageKey: id, status: { not: "PENDING" } } })) throw new ConflictException("This document has already been reviewed");
    await this.db.$transaction([this.db.tutorDocument.deleteMany({ where: { storageKey: id } }), this.db.storedFile.delete({ where: { id } })]);
    const root = filesDir();
    if (root) await rm(join(root, "uploads", id), { force: true });
    return { ok: true };
  }
}

@Controller("verification")
export class VerificationController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async mine(@CurrentUser() user: AuthenticatedUser) {
    const [profile, application, offer, documents] = await Promise.all([
      this.db.tutorProfile.findUnique({ where: { userId: user.id }, select: { status: true, headline: true, biography: true } }),
      this.db.tutorApplication.findFirst({ where: { applicantId: user.id }, orderBy: { createdAt: "desc" }, select: { status: true, reviewNotes: true } }),
      this.db.tutorOffer.findUnique({ where: { tutorId: user.id }, select: { introVideoUrl: true, introVideoStatus: true } }),
      this.db.tutorDocument.findMany({ where: { application: { applicantId: user.id } }, orderBy: { uploadedAt: "desc" } }),
    ]);
    if (!profile) throw new NotFoundException();
    const files = await this.db.storedFile.findMany({ where: { id: { in: documents.map((row) => row.storageKey) } }, select: { id: true, name: true } });
    const names = new Map(files.map((file) => [file.id, file.name]));
    return {
      profile, application, video: offer?.introVideoUrl ? { url: offer.introVideoUrl, status: offer.introVideoStatus } : null,
      documents: documents.filter((row) => names.has(row.storageKey)).map((row) => ({ id: row.id, fileId: row.storageKey, name: names.get(row.storageKey), type: row.documentType, status: row.status, uploadedAt: row.uploadedAt })),
    };
  }
}
