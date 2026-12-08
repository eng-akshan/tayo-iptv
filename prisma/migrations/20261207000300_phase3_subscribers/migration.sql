-- AlterTable
ALTER TABLE "Channel" ADD COLUMN     "epgId" TEXT;

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "lastLoginAt" TIMESTAMP(3),
ADD COLUMN     "passwordHash" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "username" TEXT;

-- AlterTable
ALTER TABLE "Device" ADD COLUMN     "activatedAt" TIMESTAMP(3),
ADD COLUMN     "activationCodeHash" TEXT,
ADD COLUMN     "activationExpiresAt" TIMESTAMP(3),
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ALTER COLUMN "tokenHash" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Package" ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'USD',
ADD COLUMN     "description" TEXT,
ADD COLUMN     "deviceLimit" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "durationDays" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "maxConnections" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "price" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "autoRenew" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "deviceLimitOverride" INTEGER,
ADD COLUMN     "maxConnectionsOverride" INTEGER,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'ACTIVE';

-- AlterTable
ALTER TABLE "PlaybackSession" ADD COLUMN     "sessionKey" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "PlaybackCredential" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlaybackCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EpgImport" (
    "id" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "programsRead" INTEGER NOT NULL DEFAULT 0,
    "programsSaved" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "EpgImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlaybackCredential_tokenHash_key" ON "PlaybackCredential"("tokenHash");

-- CreateIndex
CREATE INDEX "PlaybackCredential_customerId_expiresAt_idx" ON "PlaybackCredential"("customerId", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Channel_epgId_key" ON "Channel"("epgId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_username_key" ON "Customer"("username");

-- CreateIndex
CREATE UNIQUE INDEX "Device_activationCodeHash_key" ON "Device"("activationCodeHash");

-- CreateIndex
CREATE UNIQUE INDEX "PlaybackSession_sessionKey_key" ON "PlaybackSession"("sessionKey");

-- AddForeignKey
ALTER TABLE "PlaybackCredential" ADD CONSTRAINT "PlaybackCredential_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
