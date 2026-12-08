-- AlterTable
ALTER TABLE "Server" ADD COLUMN     "drainMode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "edgeOriginUrl" TEXT,
ADD COLUMN     "publicBaseUrl" TEXT,
ADD COLUMN     "region" TEXT,
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'WORKER',
ADD COLUMN     "sharedSecretHash" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "metadata" JSONB,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "VodItem" ADD COLUMN     "backdropUrl" TEXT,
ADD COLUMN     "description" TEXT,
ADD COLUMN     "durationSeconds" INTEGER,
ADD COLUMN     "episodeNumber" INTEGER,
ADD COLUMN     "manifestPath" TEXT,
ADD COLUMN     "parentId" TEXT,
ADD COLUMN     "posterUrl" TEXT,
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "seasonNumber" INTEGER,
ADD COLUMN     "sizeBytes" BIGINT,
ADD COLUMN     "slug" TEXT,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'REGISTERED',
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Recording" ADD COLUMN     "error" TEXT,
ADD COLUMN     "manifestPath" TEXT,
ADD COLUMN     "retentionExpiresAt" TIMESTAMP(3),
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
ADD COLUMN     "title" TEXT;

-- CreateTable
CREATE TABLE "PackageVod" (
    "packageId" TEXT NOT NULL,
    "vodItemId" TEXT NOT NULL,

    CONSTRAINT "PackageVod_pkey" PRIMARY KEY ("packageId","vodItemId")
);

-- CreateTable
CREATE TABLE "MediaJob" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "MediaJob_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MediaJob_type_entityId_startedAt_idx" ON "MediaJob"("type", "entityId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "VodItem_slug_key" ON "VodItem"("slug");

-- CreateIndex
CREATE INDEX "VodItem_kind_status_idx" ON "VodItem"("kind", "status");

-- CreateIndex
CREATE INDEX "VodItem_parentId_idx" ON "VodItem"("parentId");

-- AddForeignKey
ALTER TABLE "VodItem" ADD CONSTRAINT "VodItem_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "VodItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackageVod" ADD CONSTRAINT "PackageVod_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackageVod" ADD CONSTRAINT "PackageVod_vodItemId_fkey" FOREIGN KEY ("vodItemId") REFERENCES "VodItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
