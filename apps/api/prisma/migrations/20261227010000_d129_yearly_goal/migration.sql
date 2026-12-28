-- Yearly reading goal, and the day each book was first finished (D129). Additive only.

CREATE TYPE "ReadingGoalKind" AS ENUM ('books', 'hours');

CREATE TABLE "ReadingGoal" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "kind" "ReadingGoalKind" NOT NULL,
  "target" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ReadingGoal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReadingGoal_userId_year_key" ON "ReadingGoal"("userId", "year");

ALTER TABLE "ReadingGoal" ADD CONSTRAINT "ReadingGoal_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Book" ADD COLUMN "finishedAt" TIMESTAMP(3);

-- Books already at the end: the real day was never stored, so the last progress save is a best guess.
-- It can be later than the true day when a finished book was opened again.
UPDATE "Book" AS b
SET "finishedAt" = p."updatedAt"
FROM "ReadingProgress" AS p
WHERE p."bookId" = b."id"
  AND p."userId" = b."userId"
  AND p."percentComplete" >= 100;
