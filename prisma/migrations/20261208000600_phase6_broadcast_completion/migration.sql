-- Phase 6: real secondary transport output and content-quality observations.
ALTER TABLE "Channel"
ADD COLUMN "outputUrl" TEXT,
ADD COLUMN "freezeDetection" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "silenceDetection" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "StreamMetric"
ADD COLUMN "frozen" BOOLEAN,
ADD COLUMN "silent" BOOLEAN;
