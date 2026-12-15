CREATE TABLE "PlayerAdvertisement" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "headline" TEXT NOT NULL,
  "description" TEXT,
  "imageUrl" TEXT NOT NULL,
  "targetUrl" TEXT,
  "buttonText" TEXT NOT NULL DEFAULT 'Learn more',
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlayerAdvertisement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PlayerAdvertisement_enabled_startsAt_endsAt_idx"
ON "PlayerAdvertisement"("enabled", "startsAt", "endsAt");
