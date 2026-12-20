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
