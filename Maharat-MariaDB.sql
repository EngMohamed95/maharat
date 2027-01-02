SET NAMES utf8mb4;
SET time_zone = '+00:00';
-- CreateTable
CREATE TABLE `Course` (
    `id` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `title` VARCHAR(120) NOT NULL,
    `description` VARCHAR(1000) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `kind` ENUM('PRIVATE', 'GROUP') NOT NULL DEFAULT 'PRIVATE',
    `status` ENUM('OPEN', 'STARTED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `capacity` INTEGER NULL,
    `priceMinor` INTEGER NULL,
    `currency` CHAR(3) NULL,
    `startedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancellationReason` VARCHAR(500) NULL,

    INDEX `Course_kind_status_idx`(`kind`, `status`),
    UNIQUE INDEX `Course_tutorId_title_key`(`tutorId`, `title`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CourseSession` (
    `id` CHAR(36) NOT NULL,
    `courseId` CHAR(36) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,

    INDEX `CourseSession_courseId_startsAt_idx`(`courseId`, `startsAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CourseEnrollment` (
    `id` CHAR(36) NOT NULL,
    `courseId` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `status` ENUM('ACTIVE', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `priceMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `commissionBasisPoints` INTEGER NOT NULL,
    `platformFeeMinor` INTEGER NOT NULL,
    `tutorEarningsMinor` INTEGER NOT NULL,
    `paymentReference` VARCHAR(100) NOT NULL,
    `paidAt` DATETIME(3) NOT NULL,
    `refundedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancellationReason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CourseEnrollment_paymentReference_key`(`paymentReference`),
    INDEX `CourseEnrollment_studentId_status_idx`(`studentId`, `status`),
    INDEX `CourseEnrollment_courseId_status_idx`(`courseId`, `status`),
    UNIQUE INDEX `CourseEnrollment_courseId_studentId_key`(`courseId`, `studentId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `User` (
    `avatar` LONGTEXT NULL,
    `id` CHAR(36) NOT NULL,
    `email` VARCHAR(320) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `displayName` VARCHAR(120) NOT NULL,
    `status` ENUM('ACTIVE', 'SUSPENDED', 'DELETED') NOT NULL DEFAULT 'ACTIVE',
    `emailVerifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    INDEX `User_status_idx`(`status`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Session` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `ipAddress` VARCHAR(45) NULL,
    `userAgent` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Session_tokenHash_key`(`tokenHash`),
    INDEX `Session_userId_expiresAt_idx`(`userId`, `expiresAt`),
    INDEX `Session_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Role` (
    `id` CHAR(36) NOT NULL,
    `name` ENUM('STUDENT', 'TUTOR', 'ADMIN') NOT NULL,
    `description` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Role_name_key`(`name`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserRole` (
    `userId` CHAR(36) NOT NULL,
    `roleId` CHAR(36) NOT NULL,
    `grantedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `grantedBy` CHAR(36) NULL,

    INDEX `UserRole_roleId_idx`(`roleId`),
    PRIMARY KEY (`userId`, `roleId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StudentProfile` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `nativeLanguage` VARCHAR(10) NULL,
    `timeZone` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    `bio` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `StudentProfile_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TutorProfile` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `headline` VARCHAR(180) NOT NULL,
    `biography` TEXT NOT NULL,
    `timeZone` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    `hourlyRateMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `status` ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'DRAFT',
    `averageRating` DECIMAL(3, 2) NULL,
    `reviewCount` INTEGER NOT NULL DEFAULT 0,
    `approvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TutorProfile_userId_key`(`userId`),
    UNIQUE INDEX `TutorProfile_slug_key`(`slug`),
    INDEX `TutorProfile_status_idx`(`status`),
    INDEX `TutorProfile_currency_hourlyRateMinor_idx`(`currency`, `hourlyRateMinor`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Language` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(10) NOT NULL,
    `nameEn` VARCHAR(100) NOT NULL,
    `nameAr` VARCHAR(100) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Language_code_key`(`code`),
    INDEX `Language_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TutorLanguage` (
    `tutorProfileId` CHAR(36) NOT NULL,
    `languageId` CHAR(36) NOT NULL,
    `proficiency` INTEGER NOT NULL,
    `isNative` BOOLEAN NOT NULL DEFAULT false,

    INDEX `TutorLanguage_languageId_proficiency_idx`(`languageId`, `proficiency`),
    PRIMARY KEY (`tutorProfileId`, `languageId`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TutorApplication` (
    `id` CHAR(36) NOT NULL,
    `applicantId` CHAR(36) NOT NULL,
    `status` ENUM('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'WITHDRAWN') NOT NULL DEFAULT 'DRAFT',
    `submittedAt` DATETIME(3) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewerId` CHAR(36) NULL,
    `reviewNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TutorApplication_applicantId_status_idx`(`applicantId`, `status`),
    INDEX `TutorApplication_status_submittedAt_idx`(`status`, `submittedAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TutorDocument` (
    `id` CHAR(36) NOT NULL,
    `applicationId` CHAR(36) NOT NULL,
    `documentType` VARCHAR(50) NOT NULL,
    `storageKey` VARCHAR(500) NOT NULL,
    `status` ENUM('PENDING', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `uploadedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `verifiedAt` DATETIME(3) NULL,

    INDEX `TutorDocument_applicationId_status_idx`(`applicationId`, `status`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvailabilityRule` (
    `id` CHAR(36) NOT NULL,
    `tutorProfileId` CHAR(36) NOT NULL,
    `dayOfWeek` INTEGER NOT NULL,
    `startMinute` INTEGER NOT NULL,
    `endMinute` INTEGER NOT NULL,
    `timeZone` VARCHAR(64) NOT NULL,
    `effectiveFrom` DATE NOT NULL,
    `effectiveUntil` DATE NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AvailabilityRule_tutorProfileId_dayOfWeek_isActive_idx`(`tutorProfileId`, `dayOfWeek`, `isActive`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AvailabilityException` (
    `id` CHAR(36) NOT NULL,
    `tutorProfileId` CHAR(36) NOT NULL,
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `isAvailable` BOOLEAN NOT NULL DEFAULT false,
    `note` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AvailabilityException_tutorProfileId_startsAt_endsAt_idx`(`tutorProfileId`, `startsAt`, `endsAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Booking` (
    `courseId` CHAR(36) NULL,
    `id` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `type` ENUM('TRIAL', 'REGULAR') NOT NULL,
    `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
    `startsAt` DATETIME(3) NOT NULL,
    `endsAt` DATETIME(3) NOT NULL,
    `timeZone` VARCHAR(64) NOT NULL,
    `priceMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `commissionBasisPoints` INTEGER NOT NULL,
    `platformFeeMinor` INTEGER NOT NULL,
    `tutorEarningsMinor` INTEGER NOT NULL,
    `paymentHoldExpiresAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancellationReason` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Booking_courseId_status_idx`(`courseId`, `status`),
    INDEX `Booking_studentId_status_startsAt_idx`(`studentId`, `status`, `startsAt`),
    INDEX `Booking_tutorId_status_startsAt_idx`(`tutorId`, `status`, `startsAt`),
    INDEX `Booking_status_paymentHoldExpiresAt_idx`(`status`, `paymentHoldExpiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LessonSession` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `status` ENUM('SCHEDULED', 'STARTED', 'COMPLETED', 'NO_SHOW_STUDENT', 'NO_SHOW_TUTOR', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `tutorNotes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `LessonSession_bookingId_key`(`bookingId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Review` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `authorId` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `rating` INTEGER NOT NULL,
    `comment` TEXT NULL,
    `isVisible` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Review_bookingId_key`(`bookingId`),
    INDEX `Review_tutorId_isVisible_createdAt_idx`(`tutorId`, `isVisible`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Payment` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `provider` VARCHAR(30) NOT NULL,
    `providerReference` VARCHAR(255) NULL,
    `status` ENUM('PENDING', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED', 'EXPIRED', 'PARTIALLY_REFUNDED', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `amountMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `idempotencyKey` VARCHAR(100) NOT NULL,
    `expiresAt` DATETIME(3) NULL,
    `authorizedAt` DATETIME(3) NULL,
    `capturedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Payment_providerReference_key`(`providerReference`),
    UNIQUE INDEX `Payment_idempotencyKey_key`(`idempotencyKey`),
    INDEX `Payment_bookingId_status_idx`(`bookingId`, `status`),
    INDEX `Payment_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaymentEvent` (
    `id` CHAR(36) NOT NULL,
    `paymentId` CHAR(36) NOT NULL,
    `type` ENUM('CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUND_CREATED', 'REFUND_COMPLETED') NOT NULL,
    `providerEventId` VARCHAR(255) NULL,
    `payload` JSON NOT NULL,
    `occurredAt` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PaymentEvent_providerEventId_key`(`providerEventId`),
    INDEX `PaymentEvent_paymentId_occurredAt_idx`(`paymentId`, `occurredAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Refund` (
    `id` CHAR(36) NOT NULL,
    `paymentId` CHAR(36) NOT NULL,
    `providerReference` VARCHAR(255) NULL,
    `status` ENUM('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `amountMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completedAt` DATETIME(3) NULL,

    UNIQUE INDEX `Refund_providerReference_key`(`providerReference`),
    INDEX `Refund_paymentId_status_idx`(`paymentId`, `status`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LedgerEntry` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NULL,
    `paymentId` CHAR(36) NULL,
    `refundId` CHAR(36) NULL,
    `account` ENUM('CASH', 'TUTOR_PAYABLE', 'PLATFORM_REVENUE', 'REFUNDS_PAYABLE') NOT NULL,
    `direction` ENUM('DEBIT', 'CREDIT') NOT NULL,
    `amountMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `description` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LedgerEntry_bookingId_idx`(`bookingId`),
    INDEX `LedgerEntry_paymentId_idx`(`paymentId`),
    INDEX `LedgerEntry_account_currency_createdAt_idx`(`account`, `currency`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Payout` (
    `id` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `status` ENUM('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `amountMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `providerReference` VARCHAR(255) NULL,
    `periodStart` DATETIME(3) NOT NULL,
    `periodEnd` DATETIME(3) NOT NULL,
    `paidAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Payout_providerReference_key`(`providerReference`),
    INDEX `Payout_tutorId_status_createdAt_idx`(`tutorId`, `status`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PayoutItem` (
    `id` CHAR(36) NOT NULL,
    `payoutId` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `ledgerEntryId` CHAR(36) NOT NULL,
    `amountMinor` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PayoutItem_ledgerEntryId_key`(`ledgerEntryId`),
    INDEX `PayoutItem_bookingId_idx`(`bookingId`),
    UNIQUE INDEX `PayoutItem_payoutId_bookingId_key`(`payoutId`, `bookingId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` CHAR(36) NOT NULL,
    `actorId` CHAR(36) NULL,
    `action` VARCHAR(100) NOT NULL,
    `resourceType` VARCHAR(100) NOT NULL,
    `resourceId` CHAR(36) NULL,
    `ipAddress` VARCHAR(45) NULL,
    `userAgent` VARCHAR(500) NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_actorId_createdAt_idx`(`actorId`, `createdAt`),
    INDEX `AuditLog_resourceType_resourceId_createdAt_idx`(`resourceType`, `resourceId`, `createdAt`),
    INDEX `AuditLog_action_createdAt_idx`(`action`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Course` ADD CONSTRAINT `Course_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CourseSession` ADD CONSTRAINT `CourseSession_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `Course`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CourseEnrollment` ADD CONSTRAINT `CourseEnrollment_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `Course`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CourseEnrollment` ADD CONSTRAINT `CourseEnrollment_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Session` ADD CONSTRAINT `Session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserRole` ADD CONSTRAINT `UserRole_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserRole` ADD CONSTRAINT `UserRole_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentProfile` ADD CONSTRAINT `StudentProfile_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorProfile` ADD CONSTRAINT `TutorProfile_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorLanguage` ADD CONSTRAINT `TutorLanguage_tutorProfileId_fkey` FOREIGN KEY (`tutorProfileId`) REFERENCES `TutorProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorLanguage` ADD CONSTRAINT `TutorLanguage_languageId_fkey` FOREIGN KEY (`languageId`) REFERENCES `Language`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorApplication` ADD CONSTRAINT `TutorApplication_applicantId_fkey` FOREIGN KEY (`applicantId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorApplication` ADD CONSTRAINT `TutorApplication_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorDocument` ADD CONSTRAINT `TutorDocument_applicationId_fkey` FOREIGN KEY (`applicationId`) REFERENCES `TutorApplication`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvailabilityRule` ADD CONSTRAINT `AvailabilityRule_tutorProfileId_fkey` FOREIGN KEY (`tutorProfileId`) REFERENCES `TutorProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AvailabilityException` ADD CONSTRAINT `AvailabilityException_tutorProfileId_fkey` FOREIGN KEY (`tutorProfileId`) REFERENCES `TutorProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_courseId_fkey` FOREIGN KEY (`courseId`) REFERENCES `Course`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `LessonSession` ADD CONSTRAINT `LessonSession_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Review` ADD CONSTRAINT `Review_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Review` ADD CONSTRAINT `Review_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Review` ADD CONSTRAINT `Review_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaymentEvent` ADD CONSTRAINT `PaymentEvent_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `Payment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Refund` ADD CONSTRAINT `Refund_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `Payment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LedgerEntry` ADD CONSTRAINT `LedgerEntry_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `LedgerEntry` ADD CONSTRAINT `LedgerEntry_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `Payment`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `LedgerEntry` ADD CONSTRAINT `LedgerEntry_refundId_fkey` FOREIGN KEY (`refundId`) REFERENCES `Refund`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Payout` ADD CONSTRAINT `Payout_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PayoutItem` ADD CONSTRAINT `PayoutItem_payoutId_fkey` FOREIGN KEY (`payoutId`) REFERENCES `Payout`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PayoutItem` ADD CONSTRAINT `PayoutItem_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PayoutItem` ADD CONSTRAINT `PayoutItem_ledgerEntryId_fkey` FOREIGN KEY (`ledgerEntryId`) REFERENCES `LedgerEntry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE `TutorProfile`
  ADD CONSTRAINT `TutorProfile_hourlyRateMinor_check` CHECK (`hourlyRateMinor` >= 0),
  ADD CONSTRAINT `TutorProfile_currency_check` CHECK (`currency` REGEXP BINARY '^[A-Z]{3}$'),
  ADD CONSTRAINT `TutorProfile_rating_check` CHECK (`averageRating` IS NULL OR (`averageRating` >= 1 AND `averageRating` <= 5)),
  ADD CONSTRAINT `TutorProfile_reviewCount_check` CHECK (`reviewCount` >= 0);

ALTER TABLE `TutorLanguage`
  ADD CONSTRAINT `TutorLanguage_proficiency_check` CHECK (`proficiency` BETWEEN 1 AND 5);

ALTER TABLE `AvailabilityRule`
  ADD CONSTRAINT `AvailabilityRule_dayOfWeek_check` CHECK (`dayOfWeek` BETWEEN 0 AND 6),
  ADD CONSTRAINT `AvailabilityRule_minutes_check` CHECK (
    `startMinute` >= 0 AND `startMinute` < 1440 AND
    `endMinute` > 0 AND `endMinute` <= 1440 AND
    `startMinute` < `endMinute`
  ),
  ADD CONSTRAINT `AvailabilityRule_dates_check` CHECK (`effectiveUntil` IS NULL OR `effectiveUntil` >= `effectiveFrom`),
  ADD CONSTRAINT `AvailabilityRule_timeZone_check` CHECK (length(trim(`timeZone`)) > 0);

ALTER TABLE `AvailabilityException`
  ADD CONSTRAINT `AvailabilityException_time_range_check` CHECK (`startsAt` < `endsAt`);

ALTER TABLE `Booking`
  ADD CONSTRAINT `Booking_time_range_check` CHECK (`startsAt` < `endsAt`),
  ADD CONSTRAINT `Booking_parties_check` CHECK (`studentId` <> `tutorId`),
  ADD CONSTRAINT `Booking_amounts_check` CHECK (
    `priceMinor` >= 0 AND `platformFeeMinor` >= 0 AND `tutorEarningsMinor` >= 0 AND
    `priceMinor` = `platformFeeMinor` + `tutorEarningsMinor`
  ),
  ADD CONSTRAINT `Booking_commission_check` CHECK (`commissionBasisPoints` BETWEEN 0 AND 10000),
  ADD CONSTRAINT `Booking_currency_check` CHECK (`currency` REGEXP BINARY '^[A-Z]{3}$'),
  ADD CONSTRAINT `Booking_timeZone_check` CHECK (length(trim(`timeZone`)) > 0);

ALTER TABLE `Review`
  ADD CONSTRAINT `Review_rating_check` CHECK (`rating` BETWEEN 1 AND 5);

ALTER TABLE `Payment`
  ADD CONSTRAINT `Payment_amount_check` CHECK (`amountMinor` >= 0),
  ADD CONSTRAINT `Payment_currency_check` CHECK (`currency` REGEXP BINARY '^[A-Z]{3}$');

ALTER TABLE `Refund`
  ADD CONSTRAINT `Refund_amount_check` CHECK (`amountMinor` > 0),
  ADD CONSTRAINT `Refund_currency_check` CHECK (`currency` REGEXP BINARY '^[A-Z]{3}$');

ALTER TABLE `LedgerEntry`
  ADD CONSTRAINT `LedgerEntry_amount_check` CHECK (`amountMinor` > 0),
  ADD CONSTRAINT `LedgerEntry_currency_check` CHECK (`currency` REGEXP BINARY '^[A-Z]{3}$'),
  ADD CONSTRAINT `LedgerEntry_source_check` CHECK (
    `bookingId` IS NOT NULL OR `paymentId` IS NOT NULL OR `refundId` IS NOT NULL
  );

ALTER TABLE `Payout`
  ADD CONSTRAINT `Payout_amount_check` CHECK (`amountMinor` > 0),
  ADD CONSTRAINT `Payout_currency_check` CHECK (`currency` REGEXP BINARY '^[A-Z]{3}$'),
  ADD CONSTRAINT `Payout_period_check` CHECK (`periodStart` < `periodEnd`);

ALTER TABLE `PayoutItem`
  ADD CONSTRAINT `PayoutItem_amount_check` CHECK (`amountMinor` > 0);

ALTER TABLE `Course` ADD CONSTRAINT `Course_group_fields_check` CHECK (
  `kind` = 'PRIVATE' OR (`capacity` BETWEEN 2 AND 100 AND `priceMinor` >= 0 AND `currency` REGEXP BINARY '^[A-Z]{3}$')
);
ALTER TABLE `CourseSession` ADD CONSTRAINT `CourseSession_time_range_check` CHECK (`startsAt` < `endsAt`);
ALTER TABLE `CourseEnrollment` ADD CONSTRAINT `CourseEnrollment_amounts_check` CHECK (
    `priceMinor` >= 0 AND `platformFeeMinor` >= 0 AND `tutorEarningsMinor` >= 0
    AND `priceMinor` = `platformFeeMinor` + `tutorEarningsMinor`
  );
ALTER TABLE `CourseEnrollment` ADD CONSTRAINT `CourseEnrollment_commission_check` CHECK (`commissionBasisPoints` BETWEEN 0 AND 10000);
ALTER TABLE `CourseEnrollment` ADD CONSTRAINT `CourseEnrollment_currency_check` CHECK (`currency` REGEXP BINARY '^[A-Z]{3}$');

INSERT INTO `Role` (id,name,description) VALUES (UUID(),'STUDENT','student platform role'),(UUID(),'TUTOR','tutor platform role'),(UUID(),'ADMIN','admin platform role');
INSERT INTO `Language` (id,code,nameEn,nameAr) VALUES (UUID(),'ar','Arabic','العربية'),(UUID(),'en','English','الإنجليزية'),(UUID(),'fr','French','الفرنسية'),(UUID(),'de','German','الألمانية'),(UUID(),'es','Spanish','الإسبانية');

-- Marketplace tables. Keep in step with Maharat-MariaDB-upgrade.sql.
-- AlterTable
ALTER TABLE `Booking` ADD COLUMN `studentPackageId` CHAR(36) NULL;

-- CreateTable
CREATE TABLE `PlatformSetting` (
    `key` VARCHAR(60) NOT NULL,
    `value` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Subject` (
    `id` CHAR(36) NOT NULL,
    `nameAr` VARCHAR(100) NOT NULL,
    `nameEn` VARCHAR(100) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    UNIQUE INDEX `Subject_nameAr_key`(`nameAr`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TutorSubject` (
    `tutorId` CHAR(36) NOT NULL,
    `subjectId` CHAR(36) NOT NULL,

    INDEX `TutorSubject_subjectId_idx`(`subjectId`),
    PRIMARY KEY (`tutorId`, `subjectId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TutorOffer` (
    `tutorId` CHAR(36) NOT NULL,
    `trialEnabled` BOOLEAN NOT NULL DEFAULT false,
    `trialMinutes` INTEGER NOT NULL DEFAULT 30,
    `trialPriceMinor` INTEGER NOT NULL DEFAULT 0,
    `introVideoUrl` VARCHAR(300) NULL,
    `introVideoStatus` ENUM('PENDING', 'VERIFIED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`tutorId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LessonPackage` (
    `id` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `lessons` INTEGER NOT NULL,
    `minutes` INTEGER NOT NULL,
    `discountPercent` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LessonPackage_tutorId_isActive_idx`(`tutorId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StudentPackage` (
    `id` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `status` ENUM('PENDING', 'ACTIVE', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `lessonsTotal` INTEGER NOT NULL,
    `lessonsLeft` INTEGER NOT NULL,
    `minutes` INTEGER NOT NULL,
    `priceMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `commissionBasisPoints` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StudentPackage_studentId_tutorId_status_idx`(`studentId`, `tutorId`, `status`),
    INDEX `StudentPackage_tutorId_status_idx`(`tutorId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Coupon` (
    `id` CHAR(36) NOT NULL,
    `code` VARCHAR(40) NOT NULL,
    `percent` INTEGER NOT NULL,
    `purpose` ENUM('BOOKING', 'PACKAGE', 'SUBSCRIPTION') NULL,
    `maxRedemptions` INTEGER NULL,
    `expiresAt` DATETIME(3) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Coupon_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Checkout` (
    `id` CHAR(36) NOT NULL,
    `number` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` CHAR(36) NOT NULL,
    `purpose` ENUM('BOOKING', 'PACKAGE', 'SUBSCRIPTION') NOT NULL,
    `targetId` CHAR(36) NOT NULL,
    `description` VARCHAR(200) NOT NULL,
    `status` ENUM('PENDING', 'PAID', 'EXPIRED', 'REFUND_PENDING', 'REFUNDED') NOT NULL DEFAULT 'PENDING',
    `listMinor` INTEGER NOT NULL,
    `discountMinor` INTEGER NOT NULL DEFAULT 0,
    `amountMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `couponId` CHAR(36) NULL,
    `provider` VARCHAR(30) NOT NULL,
    `providerReference` VARCHAR(120) NULL,
    `providerPayment` VARCHAR(120) NULL,
    `payUrl` VARCHAR(500) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `paidAt` DATETIME(3) NULL,
    `refundedAt` DATETIME(3) NULL,
    `refundReason` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Checkout_number_key`(`number`),
    UNIQUE INDEX `Checkout_providerReference_key`(`providerReference`),
    INDEX `Checkout_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `Checkout_purpose_targetId_idx`(`purpose`, `targetId`),
    INDEX `Checkout_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PayoutAccount` (
    `tutorId` CHAR(36) NOT NULL,
    `holder` VARCHAR(120) NOT NULL,
    `bank` VARCHAR(120) NOT NULL,
    `iban` VARCHAR(255) NOT NULL,
    `last4` CHAR(4) NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`tutorId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Plan` (
    `id` CHAR(36) NOT NULL,
    `nameAr` VARCHAR(100) NOT NULL,
    `nameEn` VARCHAR(100) NOT NULL,
    `priceMinor` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL,
    `days` INTEGER NOT NULL DEFAULT 30,
    `isActive` BOOLEAN NOT NULL DEFAULT true,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Subscription` (
    `id` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `planId` CHAR(36) NULL,
    `status` ENUM('TRIAL', 'ACTIVE', 'PENDING') NOT NULL,
    `days` INTEGER NOT NULL,
    `startsAt` DATETIME(3) NULL,
    `endsAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Subscription_tutorId_status_endsAt_idx`(`tutorId`, `status`, `endsAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Dispute` (
    `id` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NOT NULL,
    `openedById` CHAR(36) NOT NULL,
    `reason` VARCHAR(40) NOT NULL,
    `details` TEXT NOT NULL,
    `status` ENUM('OPEN', 'REFUNDED', 'REJECTED') NOT NULL DEFAULT 'OPEN',
    `resolution` VARCHAR(1000) NULL,
    `resolvedBy` CHAR(36) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Dispute_bookingId_key`(`bookingId`),
    INDEX `Dispute_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Attendance` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `bookingId` CHAR(36) NULL,
    `courseId` CHAR(36) NULL,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastSeenAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Attendance_bookingId_userId_idx`(`bookingId`, `userId`),
    INDEX `Attendance_courseId_userId_idx`(`courseId`, `userId`),
    INDEX `Attendance_joinedAt_idx`(`joinedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Conversation` (
    `id` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `lastMessageAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `studentReadAt` DATETIME(3) NULL,
    `tutorReadAt` DATETIME(3) NULL,

    INDEX `Conversation_tutorId_lastMessageAt_idx`(`tutorId`, `lastMessageAt`),
    UNIQUE INDEX `Conversation_studentId_tutorId_key`(`studentId`, `tutorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Message` (
    `id` CHAR(36) NOT NULL,
    `conversationId` CHAR(36) NOT NULL,
    `senderId` CHAR(36) NOT NULL,
    `body` TEXT NOT NULL,
    `masked` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Message_conversationId_createdAt_idx`(`conversationId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StoredFile` (
    `id` CHAR(36) NOT NULL,
    `ownerId` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NULL,
    `purpose` VARCHAR(20) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `mime` VARCHAR(100) NOT NULL,
    `size` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StoredFile_ownerId_purpose_studentId_idx`(`ownerId`, `purpose`, `studentId`),
    INDEX `StoredFile_studentId_createdAt_idx`(`studentId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StudentNote` (
    `id` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `body` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StudentNote_tutorId_studentId_createdAt_idx`(`tutorId`, `studentId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Assignment` (
    `id` CHAR(36) NOT NULL,
    `tutorId` CHAR(36) NOT NULL,
    `studentId` CHAR(36) NOT NULL,
    `title` VARCHAR(160) NOT NULL,
    `instructions` TEXT NOT NULL,
    `dueAt` DATETIME(3) NULL,
    `answer` TEXT NULL,
    `answerFileId` CHAR(36) NULL,
    `submittedAt` DATETIME(3) NULL,
    `grade` INTEGER NULL,
    `feedback` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Assignment_tutorId_studentId_createdAt_idx`(`tutorId`, `studentId`, `createdAt`),
    INDEX `Assignment_studentId_createdAt_idx`(`studentId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LessonRecording` (
    `bookingId` CHAR(36) NOT NULL,
    `tutorConsentAt` DATETIME(3) NULL,
    `studentConsentAt` DATETIME(3) NULL,
    `status` ENUM('RECORDING', 'READY', 'TRANSCRIBING', 'SUMMARIZED', 'FAILED') NULL,
    `videoBytes` INTEGER NOT NULL DEFAULT 0,
    `audioBytes` INTEGER NOT NULL DEFAULT 0,
    `transcript` LONGTEXT NULL,
    `summary` TEXT NULL,
    `summaryPublished` BOOLEAN NOT NULL DEFAULT false,
    `error` VARCHAR(300) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`bookingId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LessonBoard` (
    `bookingId` CHAR(36) NOT NULL,
    `data` LONGTEXT NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`bookingId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Booking` ADD CONSTRAINT `Booking_studentPackageId_fkey` FOREIGN KEY (`studentPackageId`) REFERENCES `StudentPackage`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorSubject` ADD CONSTRAINT `TutorSubject_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorSubject` ADD CONSTRAINT `TutorSubject_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorOffer` ADD CONSTRAINT `TutorOffer_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LessonPackage` ADD CONSTRAINT `LessonPackage_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentPackage` ADD CONSTRAINT `StudentPackage_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentPackage` ADD CONSTRAINT `StudentPackage_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Checkout` ADD CONSTRAINT `Checkout_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Checkout` ADD CONSTRAINT `Checkout_couponId_fkey` FOREIGN KEY (`couponId`) REFERENCES `Coupon`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PayoutAccount` ADD CONSTRAINT `PayoutAccount_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Subscription` ADD CONSTRAINT `Subscription_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Subscription` ADD CONSTRAINT `Subscription_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `Plan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Dispute` ADD CONSTRAINT `Dispute_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Dispute` ADD CONSTRAINT `Dispute_openedById_fkey` FOREIGN KEY (`openedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Conversation` ADD CONSTRAINT `Conversation_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Conversation` ADD CONSTRAINT `Conversation_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Message` ADD CONSTRAINT `Message_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `Conversation`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Message` ADD CONSTRAINT `Message_senderId_fkey` FOREIGN KEY (`senderId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoredFile` ADD CONSTRAINT `StoredFile_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StoredFile` ADD CONSTRAINT `StoredFile_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentNote` ADD CONSTRAINT `StudentNote_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentNote` ADD CONSTRAINT `StudentNote_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Assignment` ADD CONSTRAINT `Assignment_tutorId_fkey` FOREIGN KEY (`tutorId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Assignment` ADD CONSTRAINT `Assignment_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LessonRecording` ADD CONSTRAINT `LessonRecording_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LessonBoard` ADD CONSTRAINT `LessonBoard_bookingId_fkey` FOREIGN KEY (`bookingId`) REFERENCES `Booking`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `LessonPackage` ADD CONSTRAINT `LessonPackage_values_check` CHECK (`lessons` BETWEEN 2 AND 100 AND `discountPercent` BETWEEN 0 AND 90 AND `minutes` BETWEEN 30 AND 180);
ALTER TABLE `StudentPackage` ADD CONSTRAINT `StudentPackage_lessons_check` CHECK (`lessonsLeft` BETWEEN 0 AND `lessonsTotal` AND `priceMinor` >= 0);
ALTER TABLE `Checkout` ADD CONSTRAINT `Checkout_amounts_check` CHECK (`amountMinor` >= 0 AND `discountMinor` >= 0 AND `listMinor` = `discountMinor` + `amountMinor`);
ALTER TABLE `Coupon` ADD CONSTRAINT `Coupon_percent_check` CHECK (`percent` BETWEEN 1 AND 100);
ALTER TABLE `Assignment` ADD CONSTRAINT `Assignment_grade_check` CHECK (`grade` IS NULL OR `grade` BETWEEN 0 AND 100);

INSERT INTO `Subject` (id,nameAr,nameEn) VALUES
 (UUID(),'الرياضيات','Mathematics'),(UUID(),'الفيزياء','Physics'),(UUID(),'الكيمياء','Chemistry'),(UUID(),'الأحياء','Biology'),
 (UUID(),'اللغة العربية','Arabic'),(UUID(),'اللغة الإنجليزية','English'),(UUID(),'القرآن الكريم','Quran'),
 (UUID(),'البرمجة','Programming'),(UUID(),'التصميم','Design'),(UUID(),'المحاسبة','Accounting');
