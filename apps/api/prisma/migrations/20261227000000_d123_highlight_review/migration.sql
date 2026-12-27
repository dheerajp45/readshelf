-- Daily review of the reader's own highlights and the Highlights page (D123, D125). Additive only.

CREATE TYPE "ReviewFrequency" AS ENUM ('normal', 'less', 'never');

ALTER TABLE "Book" ADD COLUMN "reviewFrequency" "ReviewFrequency" NOT NULL DEFAULT 'normal';

ALTER TABLE "Highlight"
  ADD COLUMN "favourite" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "reviewDiscarded" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "reviewLastShownOn" DATE,
  ADD COLUMN "reviewTimesShown" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "reviewKept" BOOLEAN NOT NULL DEFAULT false;

-- Highlights page: newest first, page by page.
CREATE INDEX "Highlight_userId_createdAt_id_idx" ON "Highlight"("userId", "createdAt" DESC, "id" DESC);
-- Today's set, read on every Home visit.
CREATE INDEX "Highlight_userId_reviewLastShownOn_idx" ON "Highlight"("userId", "reviewLastShownOn");
