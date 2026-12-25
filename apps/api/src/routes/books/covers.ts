import express, { Router } from "express";
import { AppError } from "../../errors.js";
import { mutationLimiter, uploadLimiter } from "../../middleware/rate-limit.js";
import { currentUser, requireVerifiedEmail } from "../../middleware/session.js";
import { coverUrl, removeCover, saveCover } from "../../services/covers.js";
import { detectCoverImage } from "../../services/extract/magic.js";
import { COVER_URL_MIN_LIFE_MS, MAX_COVER_BYTES } from "../../services/limits.js";
import { bookSelect, ensureStorage, findOwnedBook, idParam } from "./shared.js";

export const coversRouter = Router();

coversRouter.get("/:id/cover-url", async (req, res) => {
  const user = currentUser(req);
  const book = await findOwnedBook(user.id, idParam(req.params.id), { coverStorageKey: true });
  if (!book.coverStorageKey) {throw new AppError(404, "NO_COVER", "This book has no cover.");}
  ensureStorage();
  res.json({
    url: await coverUrl(book.coverStorageKey),
    // The link itself lives a little longer
    expiresAt: new Date(Date.now() + COVER_URL_MIN_LIFE_MS),
  });
});

// ---------- PUT /books/:id/cover — custom cover upload (D112) ----------
// Small enough (≤ 2 MB) to send as the raw request body through the web origin (D080), so there's
// no presigned PUT, no bucket CORS and no pending row. The type is sniffed from the bytes.

const readCoverBody: express.RequestHandler = (req, res, next) => {
  const declared = Number(req.get("content-length") ?? 0);
  if (declared > MAX_COVER_BYTES) {
    next(coverTooLarge());
    return;
  }
  express.raw({ type: () => true, limit: MAX_COVER_BYTES })(req, res, (error?: unknown) => {
    if (typeof error === "object" && error !== null && "type" in error && error.type === "entity.too.large") {
      next(coverTooLarge());
      return;
    }
    next(error);
  });
};

coversRouter.put("/:id/cover", uploadLimiter, requireVerifiedEmail, readCoverBody, async (req, res) => {
  const user = currentUser(req);
  const bookId = idParam(req.params.id);
  await findOwnedBook(user.id, bookId, { id: true });
  ensureStorage();

  const bytes: unknown = req.body;
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) {
    throw new AppError(400, "COVER_MISSING", "Choose an image to use as the cover.");
  }
  if (bytes.length > MAX_COVER_BYTES) {throw coverTooLarge();}
  const type = detectCoverImage(bytes);
  if (!type) {
    throw new AppError(415, "UNSUPPORTED_IMAGE", "Covers must be a JPG, PNG or WebP image.");
  }

  await saveCover(user.id, bookId, { bytes: new Uint8Array(bytes), ...type });
  const book = await findOwnedBook(user.id, bookId, bookSelect);
  res.json({ book: { ...book, hasCover: true } });
});

// ---------- DELETE /books/:id/cover — back to the typographic cover (D112) ----------

coversRouter.delete("/:id/cover", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  await removeCover(user.id, idParam(req.params.id));
  res.status(204).end();
});

function coverTooLarge() {
  return new AppError(413, "COVER_TOO_LARGE", "Covers can be at most 2 MB.");
}
