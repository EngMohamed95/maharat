BEGIN;
ALTER TABLE "User" ADD COLUMN "avatar" TEXT;
CREATE TABLE "Course" (
  "id" UUID PRIMARY KEY,
  "tutorId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "title" VARCHAR(120) NOT NULL,
  "description" VARCHAR(1000) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Course_tutorId_title_key" ON "Course"("tutorId", "title");
ALTER TABLE "Booking" ADD COLUMN "courseId" UUID REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Booking_courseId_status_idx" ON "Booking"("courseId", "status");
COMMIT;
