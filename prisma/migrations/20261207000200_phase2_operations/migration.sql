-- AlterTable
ALTER TABLE "Server" ADD COLUMN     "activeChannels" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "networkRxMbps" DOUBLE PRECISION,
ADD COLUMN     "networkTxMbps" DOUBLE PRECISION,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'OFFLINE';

-- AlterTable
ALTER TABLE "Channel" ADD COLUMN     "activeSourceId" TEXT,
ADD COLUMN     "autoReturnPrimary" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "failoverAfterSec" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "failoverCooldownSec" INTEGER NOT NULL DEFAULT 120,
ADD COLUMN     "failoverEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "primaryRecoverySec" INTEGER NOT NULL DEFAULT 60;

-- AlterTable
ALTER TABLE "FailoverEvent" ADD COLUMN     "automatic" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "recoveredAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "ServerMetric" (
    "id" BIGSERIAL NOT NULL,
    "serverId" TEXT NOT NULL,
    "cpuPercent" DOUBLE PRECISION NOT NULL,
    "memoryPercent" DOUBLE PRECISION NOT NULL,
    "storageFreeBytes" BIGINT NOT NULL,
    "networkRxMbps" DOUBLE PRECISION NOT NULL,
    "networkTxMbps" DOUBLE PRECISION NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServerMetric_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ServerMetric_serverId_collectedAt_idx" ON "ServerMetric"("serverId", "collectedAt");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationSetting_channel_key" ON "NotificationSetting"("channel");

-- AddForeignKey
ALTER TABLE "ServerMetric" ADD CONSTRAINT "ServerMetric_serverId_fkey" FOREIGN KEY ("serverId") REFERENCES "Server"("id") ON DELETE CASCADE ON UPDATE CASCADE;
