-- D112: custom cover uploads. Cover bytes count toward the library quota.

ALTER TABLE "Book" ADD COLUMN IF NOT EXISTS "coverByteSize" INTEGER NOT NULL DEFAULT 0;
