-- D109: reading timezone, public activity opt-in, checkpointed sessions, aggregation indexes.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "readingTimezone" TEXT;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "shareReadingActivity" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ReadingSession" ADD COLUMN IF NOT EXISTS "lastConfirmedAt" TIMESTAMP(3);
ALTER TABLE "ReadingSession" ADD COLUMN IF NOT EXISTS "checkpointSeq" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ReadingSession" ADD COLUMN IF NOT EXISTS "clientSessionKey" UUID;

CREATE UNIQUE INDEX IF NOT EXISTS "ReadingSession_userId_clientSessionKey_key"
  ON "ReadingSession"("userId", "clientSessionKey");

CREATE INDEX IF NOT EXISTS "ReadingSession_userId_startedAt_idx"
  ON "ReadingSession"("userId", "startedAt");

CREATE INDEX IF NOT EXISTS "ReadingSession_userId_endedAt_idx"
  ON "ReadingSession"("userId", "endedAt");

CREATE INDEX IF NOT EXISTS "ReadingSession_userId_bookId_startedAt_idx"
  ON "ReadingSession"("userId", "bookId", "startedAt");

CREATE INDEX IF NOT EXISTS "OfflineLog_userId_loggedAt_idx"
  ON "OfflineLog"("userId", "loggedAt");
