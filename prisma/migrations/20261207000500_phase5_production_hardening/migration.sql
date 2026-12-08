-- Phase 5: verified TOTP enrollment without exposing an active secret early.
ALTER TABLE "User"
ADD COLUMN "mfaPendingSecret" TEXT,
ADD COLUMN "mfaEnabledAt" TIMESTAMP(3);

ALTER TABLE "StreamMetric"
ADD COLUMN "continuityErrors" INTEGER,
ADD COLUMN "hasAudio" BOOLEAN,
ADD COLUMN "hasVideo" BOOLEAN;
