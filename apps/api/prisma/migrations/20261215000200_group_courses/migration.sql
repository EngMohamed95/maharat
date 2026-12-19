BEGIN;
CREATE TYPE "CourseKind" AS ENUM ('PRIVATE', 'GROUP');
CREATE TYPE "CourseStatus" AS ENUM ('OPEN', 'STARTED', 'CANCELLED');
CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'CANCELLED');

ALTER TABLE "Course"
  ADD COLUMN "kind" "CourseKind" NOT NULL DEFAULT 'PRIVATE',
  ADD COLUMN "status" "CourseStatus" NOT NULL DEFAULT 'OPEN',
  ADD COLUMN "capacity" INTEGER,
  ADD COLUMN "priceMinor" INTEGER,
  ADD COLUMN "currency" CHAR(3),
  ADD COLUMN "startedAt" TIMESTAMPTZ(6),
  ADD COLUMN "cancelledAt" TIMESTAMPTZ(6),
  ADD COLUMN "cancellationReason" VARCHAR(500);
CREATE INDEX "Course_kind_status_idx" ON "Course"("kind", "status");
-- A group course always has a seat limit, a non-negative price and a currency.
ALTER TABLE "Course" ADD CONSTRAINT "Course_group_fields_check" CHECK (
  "kind" = 'PRIVATE' OR ("capacity" BETWEEN 2 AND 100 AND "priceMinor" >= 0 AND "currency" ~ '^[A-Z]{3}$')
);

CREATE TABLE "CourseSession" (
  "id" UUID PRIMARY KEY,
  "courseId" UUID NOT NULL REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "startsAt" TIMESTAMPTZ(6) NOT NULL,
  "endsAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "CourseSession_time_range_check" CHECK ("startsAt" < "endsAt")
);
CREATE INDEX "CourseSession_courseId_startsAt_idx" ON "CourseSession"("courseId", "startsAt");

CREATE TABLE "CourseEnrollment" (
  "id" UUID PRIMARY KEY,
  "courseId" UUID NOT NULL REFERENCES "Course"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "studentId" UUID NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
  "priceMinor" INTEGER NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "commissionBasisPoints" INTEGER NOT NULL,
  "platformFeeMinor" INTEGER NOT NULL,
  "tutorEarningsMinor" INTEGER NOT NULL,
  "paymentReference" VARCHAR(100) NOT NULL,
  "paidAt" TIMESTAMPTZ(6) NOT NULL,
  "refundedAt" TIMESTAMPTZ(6),
  "cancelledAt" TIMESTAMPTZ(6),
  "cancellationReason" VARCHAR(500),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "CourseEnrollment_amounts_check" CHECK (
    "priceMinor" >= 0 AND "platformFeeMinor" >= 0 AND "tutorEarningsMinor" >= 0
    AND "priceMinor" = "platformFeeMinor" + "tutorEarningsMinor"
  ),
  CONSTRAINT "CourseEnrollment_commission_check" CHECK ("commissionBasisPoints" BETWEEN 0 AND 10000),
  CONSTRAINT "CourseEnrollment_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$')
);
CREATE UNIQUE INDEX "CourseEnrollment_paymentReference_key" ON "CourseEnrollment"("paymentReference");
CREATE UNIQUE INDEX "CourseEnrollment_courseId_studentId_key" ON "CourseEnrollment"("courseId", "studentId");
CREATE INDEX "CourseEnrollment_studentId_status_idx" ON "CourseEnrollment"("studentId", "status");
CREATE INDEX "CourseEnrollment_courseId_status_idx" ON "CourseEnrollment"("courseId", "status");
COMMIT;
