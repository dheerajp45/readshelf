-- Prisma 1:1 Book ↔ ReadingProgress requires bookId unique (books are already per-user).
CREATE UNIQUE INDEX "ReadingProgress_bookId_key" ON "ReadingProgress"("bookId");
