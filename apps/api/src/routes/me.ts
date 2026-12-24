import { Router } from "express";
import { prisma } from "../db.js";
import { currentUser, requireSession } from "../middleware/session.js";
import { MAX_FILE_BYTES, USER_QUOTA_BYTES, computeUsedBytes } from "../services/limits.js";
import { isStorageConfigured } from "../storage.js";

export const meRouter = Router();
meRouter.use(requireSession);

// ---------- GET /me — who am I + library usage ----------

meRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const now = new Date();
  const [books, pendings] = await Promise.all([
    prisma.book.findMany({ where: { userId: user.id }, select: { byteSize: true, coverByteSize: true } }),
    prisma.pendingUpload.findMany({
      where: { userId: user.id, expiresAt: { gt: now } },
      select: { declaredSize: true, expiresAt: true },
    }),
  ]);

  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
    },
    library: {
      bookCount: books.length,
      usedBytes: computeUsedBytes(books, pendings, now),
      quotaBytes: USER_QUOTA_BYTES,
      maxFileBytes: MAX_FILE_BYTES,
      uploadsEnabled: isStorageConfigured(),
    },
  });
});
