-- Audit hardening (D118-D122).

-- A repeated finalize returns the same book.
ALTER TABLE "Book" ADD COLUMN "uploadId" UUID;
CREATE UNIQUE INDEX "Book_uploadId_key" ON "Book"("uploadId");

-- Webhook secret overlap and switching off endpoints that keep failing.
ALTER TABLE "WebhookEndpoint" ADD COLUMN "secondarySecretExpiresAt" TIMESTAMP(3);
ALTER TABLE "WebhookEndpoint" ADD COLUMN "consecutiveFailures" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "WebhookEndpoint" ADD COLUMN "disabledReason" TEXT;

-- Indexes already covered by a composite or unique index.
DROP INDEX IF EXISTS "ReadingProgress_userId_idx";
DROP INDEX IF EXISTS "ReadingProgress_bookId_idx";
DROP INDEX IF EXISTS "Highlight_userId_idx";
DROP INDEX IF EXISTS "Bookmark_userId_idx";
DROP INDEX IF EXISTS "Note_userId_idx";
DROP INDEX IF EXISTS "ReadingSession_userId_idx";
DROP INDEX IF EXISTS "OfflineLog_userId_idx";
DROP INDEX IF EXISTS "ActivityEvent_type_idx";

-- Retention deletes by age.
CREATE INDEX "ActivityEvent_createdAt_idx" ON "ActivityEvent"("createdAt");
CREATE INDEX "WebhookDeliveryLog_createdAt_idx" ON "WebhookDeliveryLog"("createdAt");

-- Deleted highlights, notes and bookmarks must not keep their text.
UPDATE "Highlight" SET "textSnapshot" = '' WHERE "deletedAt" IS NOT NULL;
UPDATE "Note" SET "body" = '' WHERE "deletedAt" IS NOT NULL;
UPDATE "Bookmark" SET "label" = NULL WHERE "deletedAt" IS NOT NULL;
