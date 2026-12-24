-- D114: paper page numbers and undoable offline logs. Additive, nullable columns only.

ALTER TABLE "Book" ADD COLUMN IF NOT EXISTS "paperPages" INTEGER;
ALTER TABLE "OfflineLog" ADD COLUMN IF NOT EXISTS "previousCurrent" JSONB;
ALTER TABLE "OfflineLog" ADD COLUMN IF NOT EXISTS "previousFurthest" JSONB;
