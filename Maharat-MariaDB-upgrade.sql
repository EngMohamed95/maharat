-- Maharat marketplace upgrade (pricing, wallet, messages, files, disputes, recordings).
-- Run ONCE on a database created before this version, after taking a backup and BEFORE deploying the new code.
-- It only adds tables and one nullable column; the previous version of the site keeps working after it runs.
-- New installations use Maharat-MariaDB.sql alone, which already contains all of this.
SET NAMES utf8mb4;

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
