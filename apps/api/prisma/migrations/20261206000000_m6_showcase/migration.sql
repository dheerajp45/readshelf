-- M6 showcase: pickable username + per-highlight public opt-in (D095, D006)

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "showcaseUsername" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_showcaseUsername_key" ON "User"("showcaseUsername");

ALTER TABLE "Highlight" ADD COLUMN IF NOT EXISTS "showcasePublic" BOOLEAN NOT NULL DEFAULT false;
