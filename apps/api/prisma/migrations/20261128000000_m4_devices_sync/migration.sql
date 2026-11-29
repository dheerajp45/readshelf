-- Milestone 4: devices + sync counter (D048, D082, D092)

ALTER TABLE "User" ADD COLUMN "syncCounter" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "Device" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "Device_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Device_userId_idx" ON "Device"("userId");

ALTER TABLE "Device" ADD CONSTRAINT "Device_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReadingProgress"
  ADD COLUMN "lastDeviceId" UUID,
  ADD COLUMN "syncVersion" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "ReadingProgress_userId_syncVersion_idx" ON "ReadingProgress"("userId", "syncVersion");

ALTER TABLE "ReadingProgress" ADD CONSTRAINT "ReadingProgress_lastDeviceId_fkey"
  FOREIGN KEY ("lastDeviceId") REFERENCES "Device"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Highlight" ADD COLUMN "syncVersion" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Highlight_userId_syncVersion_idx" ON "Highlight"("userId", "syncVersion");

ALTER TABLE "Bookmark" ADD COLUMN "syncVersion" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Bookmark_userId_syncVersion_idx" ON "Bookmark"("userId", "syncVersion");

ALTER TABLE "Note" ADD COLUMN "syncVersion" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Note_userId_syncVersion_idx" ON "Note"("userId", "syncVersion");

CREATE TABLE "ReadingSettings" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "bookId" UUID,
    "preferences" JSONB NOT NULL,
    "syncVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ReadingSettings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ReadingSettings_userId_bookId_idx" ON "ReadingSettings"("userId", "bookId");
CREATE UNIQUE INDEX "ReadingSettings_user_global_key" ON "ReadingSettings"("userId") WHERE "bookId" IS NULL;
CREATE UNIQUE INDEX "ReadingSettings_user_book_key" ON "ReadingSettings"("userId", "bookId") WHERE "bookId" IS NOT NULL;
CREATE INDEX "ReadingSettings_userId_syncVersion_idx" ON "ReadingSettings"("userId", "syncVersion");

ALTER TABLE "ReadingSettings" ADD CONSTRAINT "ReadingSettings_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReadingSettings" ADD CONSTRAINT "ReadingSettings_bookId_fkey"
  FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReadingSession" ADD COLUMN "deviceId" UUID;
ALTER TABLE "ReadingSession" ADD CONSTRAINT "ReadingSession_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ActivityEvent" ADD COLUMN "deviceId" UUID;
ALTER TABLE "ActivityEvent" ADD CONSTRAINT "ActivityEvent_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE SET NULL ON UPDATE CASCADE;
