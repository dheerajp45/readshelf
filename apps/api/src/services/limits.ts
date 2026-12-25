import { AppError } from "../errors.js";

/** Max cover image size, extracted or uploaded (D112). */
export const MAX_COVER_BYTES = 2 * 1024 * 1024;
/** Real images barely compress; a high ratio means padding that would dodge the storage quota. */
export const MAX_COVER_UNPACK_RATIO = 4;
/** Covers are fetched with links that stay the same for an hour, so browsers can reuse their copy. */
export const COVER_URL_WINDOW_MS = 60 * 60 * 1000;
export const COVER_URL_MIN_LIFE_MS = 60 * 60 * 1000;

/** Far above real use; they stop a script from filling the shared database (D121). */
export const MAX_BOOKS_PER_USER = 1000;
export const MAX_HIGHLIGHTS_PER_BOOK = 5000;
export const MAX_NOTES_PER_BOOK = 5000;
export const MAX_BOOKMARKS_PER_BOOK = 1000;
export const MAX_LOGS_PER_BOOK = 2000;

export function limitReached(message: string): AppError {
  return new AppError(409, "LIMIT_REACHED", message);
}

/** Upload limits (D031). Kept in one place so UI messages and checks agree. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB per file
export const USER_QUOTA_BYTES = 250 * 1024 * 1024; // 250 MB per user
export const PENDING_UPLOAD_TTL_MS = 15 * 60 * 1000; // pending upload expires after ~15 min (D088)
export const UPLOAD_URL_TTL_SECONDS = 10 * 60; // presigned PUT lives 10 min
/**
 * Second account-deletion sweep (D094). A browser can still finish a presigned book PUT after the
 * account is gone: the URL lives UPLOAD_URL_TTL_SECONDS, and a PUT that started just before expiry
 * may keep streaming a large file. Sweep again after the pending-upload TTL plus a margin.
 */
export const ACCOUNT_RESWEEP_DELAY_MS = PENDING_UPLOAD_TTL_MS + 15 * 60 * 1000;
export const DOWNLOAD_URL_TTL_SECONDS = 10 * 60; // presigned GET lives 10 min (D085)

export type BookFormat = "pdf" | "epub";

export const FORMAT_MIME: Record<BookFormat, string> = {
  pdf: "application/pdf",
  epub: "application/epub+zip",
};

/** Format from the file name. The real check happens at finalize with magic bytes (D032). */
export function formatFromFileName(fileName: string): BookFormat | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".pdf")) {return "pdf";}
  if (lower.endsWith(".epub")) {return "epub";}
  return null;
}

/** "My Book (2nd ed).pdf" → "My Book (2nd ed)" — used when the file has no title metadata. */
export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").replaceAll(/[_]+/g, " ").trim();
  return base.length > 0 ? base.slice(0, 300) : "Untitled";
}

type SizedBook = { byteSize: number; coverByteSize?: number };
type SizedPending = { declaredSize: number; expiresAt: Date };

/** Quota usage = finalized books + their covers (D112) + unexpired pending uploads (D088). */
export function computeUsedBytes(books: Array<SizedBook>, pending: Array<SizedPending>, now: Date): number {
  const booksBytes = books.reduce((sum, b) => sum + b.byteSize + (b.coverByteSize ?? 0), 0);
  const pendingBytes = pending
    .filter((p) => p.expiresAt.getTime() > now.getTime())
    .reduce((sum, p) => sum + p.declaredSize, 0);
  return booksBytes + pendingBytes;
}
