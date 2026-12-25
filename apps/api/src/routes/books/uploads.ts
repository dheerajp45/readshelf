/* eslint-disable no-console -- cover failures must be logged without failing uploads */
import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../db.js";
import { AppError } from "../../errors.js";
import { uploadLimiter } from "../../middleware/rate-limit.js";
import { currentUser, requireVerifiedEmail } from "../../middleware/session.js";
import { saveCover } from "../../services/covers.js";
import {
  FORMAT_MIME,
  MAX_BOOKS_PER_USER,
  MAX_FILE_BYTES,
  PENDING_UPLOAD_TTL_MS,
  UPLOAD_URL_TTL_SECONDS,
  USER_QUOTA_BYTES,
  computeUsedBytes,
  formatFromFileName,
  limitReached,
} from "../../services/limits.js";
import { cancelUpload, finalizeUpload } from "../../services/uploads.js";
import { presignUpload } from "../../storage.js";
import { ensureStorage, lockUser } from "./shared.js";

/** Uploading a book: ask for a link, send the file to storage, then finalize. */
export const uploadsRouter = Router();

// ---------- POST /books/upload-request — step 1 of upload (D030, D088) ----------

const uploadRequestBody = z.object({
  fileName: z.string().trim().min(1).max(255),
  size: z.number().int().positive(),
  rightsAcknowledged: z.literal(true, {
    error: "Confirm you have the right to store this file.",
  }),
});

uploadsRouter.post("/upload-request", uploadLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const body = uploadRequestBody.parse(req.body);
  ensureStorage();

  const format = formatFromFileName(body.fileName);
  if (!format) {
    throw new AppError(415, "UNSUPPORTED_FORMAT", "Only PDF and EPUB files can be uploaded.");
  }
  if (body.size > MAX_FILE_BYTES) {
    throw new AppError(413, "FILE_TOO_LARGE", "Files can be at most 50 MB.");
  }

  // A holding key only: finalize copies the file away, so this link can never change a finished book
  const storageKey = `users/${user.id}/uploads/${randomUUID()}.${format}`;
  const now = new Date();

  // Lock this user's row so two parallel requests can't both pass the quota check (D088).
  const pending = await prisma.$transaction(async (tx) => {
    await lockUser(tx, user.id);

    const [books, pendings] = await Promise.all([
      tx.book.findMany({ where: { userId: user.id }, select: { byteSize: true, coverByteSize: true } }),
      tx.pendingUpload.findMany({
        where: { userId: user.id, expiresAt: { gt: now } },
        select: { declaredSize: true, expiresAt: true },
      }),
    ]);
    if (books.length + pendings.length >= MAX_BOOKS_PER_USER) {
      throw limitReached(`You can keep up to ${MAX_BOOKS_PER_USER} books. Delete one to make room.`);
    }
    const used = computeUsedBytes(books, pendings, now);
    if (used + body.size > USER_QUOTA_BYTES) {
      throw new AppError(
        409,
        "QUOTA_EXCEEDED",
        "This file would go over your 250 MB library limit. Delete a book to make room.",
      );
    }

    return tx.pendingUpload.create({
      data: {
        userId: user.id,
        storageKey,
        format,
        declaredSize: body.size,
        fileName: body.fileName,
        rightsAcknowledgedAt: now,
        expiresAt: new Date(now.getTime() + PENDING_UPLOAD_TTL_MS),
      },
    });
  });

  const contentType = FORMAT_MIME[format];
  const uploadUrl = await presignUpload(storageKey, contentType, body.size, UPLOAD_URL_TTL_SECONDS);

  res.status(201).json({
    uploadId: pending.id,
    uploadUrl,
    method: "PUT",
    headers: { "Content-Type": contentType },
    expiresAt: pending.expiresAt,
  });
});

// ---------- POST /books/finalize — step 3 of upload (D034, D035, D084, D088) ----------

const finalizeBody = z.object({ uploadId: z.uuid() });

uploadsRouter.post("/finalize", uploadLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const { uploadId } = finalizeBody.parse(req.body);
  ensureStorage();
  const { book, cover, created } = await finalizeUpload(user.id, uploadId);

  let hasCover = Boolean(book.coverStorageKey);
  // Extracted EPUB covers go through the same path as uploaded ones (D112).
  if (cover) {
    try {
      await saveCover(user.id, book.id, cover);
      hasCover = true;
    } catch (error) {
      console.warn("[epub] cover not stored", error instanceof AppError ? error.code : error);
    }
  }
  const { coverStorageKey: _hidden, ...publicBook } = book;
  res.status(created ? 201 : 200).json({ book: { ...publicBook, hasCover } });
});

// ---------- DELETE /books/uploads/:uploadId — cancel, so an unfinished file stops using quota ----------

uploadsRouter.delete("/uploads/:uploadId", uploadLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = z.uuid().safeParse(req.params.uploadId);
  if (id.success) {
    await cancelUpload(user.id, id.data);
  }
  res.status(204).end();
});
