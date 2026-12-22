-- AlterTable
ALTER TABLE `UserProfile` ADD COLUMN `picName` VARCHAR(191) NULL,
    ADD COLUMN `picSignatureUrl` LONGTEXT NULL;

-- CreateTable
CREATE TABLE `SignatureSession` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `requestId` VARCHAR(191) NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'PENDING',
    `signatureUrl` LONGTEXT NULL,
    `signerName` VARCHAR(191) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `SignatureSession_userId_idx`(`userId`),
    INDEX `SignatureSession_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
