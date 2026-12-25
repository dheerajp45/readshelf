import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";

type Tx = Prisma.TransactionClient;

/**
 * Lock the user row, bump syncCounter, return the new number (D082).
 * Call inside the same transaction as the synced write.
 */
export async function nextSyncVersion(tx: Tx, userId: string): Promise<number> {
  const rows = await tx.$queryRaw<Array<{ syncCounter: number }>>`
    UPDATE "User"
    SET "syncCounter" = "syncCounter" + 1
    WHERE id = ${userId}::uuid
    RETURNING "syncCounter"
  `;
  const next = rows[0]?.syncCounter;
  if (typeof next !== "number") {
    throw new Error("Failed to bump sync counter.");
  }
  return next;
}

export type SyncPull = {
  cursor: number;
  /** True when more changes are waiting: ask again with the new cursor. */
  hasMore: boolean;
  progress: Array<{
    id: string;
    bookId: string;
    currentPosition: unknown;
    furthestPosition: unknown;
    percentComplete: number;
    lastDeviceId: string | null;
    lastDeviceLabel: string | null;
    syncVersion: number;
    updatedAt: string;
  }>;
  highlights: Array<{
    id: string;
    bookId: string;
    position: unknown;
    textSnapshot: string;
    color: string;
    syncVersion: number;
    updatedAt: string;
    deletedAt: string | null;
  }>;
  bookmarks: Array<{
    id: string;
    bookId: string;
    position: unknown;
    label: string | null;
    syncVersion: number;
    updatedAt: string;
    deletedAt: string | null;
  }>;
  notes: Array<{
    id: string;
    bookId: string;
    body: string;
    highlightId: string | null;
    position: unknown;
    syncVersion: number;
    updatedAt: string;
    deletedAt: string | null;
  }>;
  settings: Array<{
    id: string;
    bookId: string | null;
    preferences: unknown;
    syncVersion: number;
    updatedAt: string;
    deletedAt: string | null;
  }>;
};

/** Rows per kind in one answer, so an old cursor can't ask for a whole library of notes at once. */
export const SYNC_PAGE_SIZE = 500;

/** Where a page ends: the last version that every kind of row has been sent up to. */
export function syncPageCursor(
  counter: number,
  pages: Array<Array<{ syncVersion: number }>>,
  pageSize = SYNC_PAGE_SIZE,
): number {
  const full = pages.filter((rows) => rows.length >= pageSize);
  return Math.min(counter, ...full.map((rows) => rows.at(-1)!.syncVersion));
}

/** Rows with syncVersion > since for this user (incl. tombstones), oldest change first. */
export async function pullSync(userId: string, since: number): Promise<SyncPull> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { syncCounter: true },
  });
  const counter = user?.syncCounter ?? 0;

  const pages = await Promise.all([
    prisma.readingProgress.findMany({
      where: { userId, syncVersion: { gt: since } },
      select: {
        id: true,
        bookId: true,
        currentPosition: true,
        furthestPosition: true,
        percentComplete: true,
        lastDeviceId: true,
        lastDevice: { select: { label: true, revokedAt: true } },
        syncVersion: true,
        updatedAt: true,
      },
      orderBy: { syncVersion: "asc" },
      take: SYNC_PAGE_SIZE,
    }),
    prisma.highlight.findMany({
      where: { userId, syncVersion: { gt: since } },
      orderBy: { syncVersion: "asc" },
      take: SYNC_PAGE_SIZE,
    }),
    prisma.bookmark.findMany({
      where: { userId, syncVersion: { gt: since } },
      orderBy: { syncVersion: "asc" },
      take: SYNC_PAGE_SIZE,
    }),
    prisma.note.findMany({
      where: { userId, syncVersion: { gt: since } },
      orderBy: { syncVersion: "asc" },
      take: SYNC_PAGE_SIZE,
    }),
    prisma.readingSettings.findMany({
      where: { userId, syncVersion: { gt: since } },
      orderBy: { syncVersion: "asc" },
      take: SYNC_PAGE_SIZE,
    }),
  ]);

  const cursor = syncPageCursor(counter, pages);
  const hasMore = cursor < counter && pages.some((rows) => rows.length >= SYNC_PAGE_SIZE);
  const upTo = <T extends { syncVersion: number }>(rows: Array<T>) =>
    hasMore ? rows.filter((row) => row.syncVersion <= cursor) : rows;
  const [progress, highlights, bookmarks, notes, settings] = pages;

  return {
    cursor,
    hasMore,
    progress: upTo(progress).map((row) => ({
      id: row.id,
      bookId: row.bookId,
      currentPosition: row.currentPosition,
      furthestPosition: row.furthestPosition,
      percentComplete: row.percentComplete,
      lastDeviceId: row.lastDeviceId,
      lastDeviceLabel:
        row.lastDevice && !row.lastDevice.revokedAt ? row.lastDevice.label : null,
      syncVersion: row.syncVersion,
      updatedAt: row.updatedAt.toISOString(),
    })),
    highlights: upTo(highlights).map((row) => ({
      id: row.id,
      bookId: row.bookId,
      position: row.position,
      textSnapshot: row.textSnapshot,
      color: row.color,
      syncVersion: row.syncVersion,
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
    })),
    bookmarks: upTo(bookmarks).map((row) => ({
      id: row.id,
      bookId: row.bookId,
      position: row.position,
      label: row.label,
      syncVersion: row.syncVersion,
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
    })),
    notes: upTo(notes).map((row) => ({
      id: row.id,
      bookId: row.bookId,
      body: row.body,
      highlightId: row.highlightId,
      position: row.position,
      syncVersion: row.syncVersion,
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
    })),
    settings: upTo(settings).map((row) => ({
      id: row.id,
      bookId: row.bookId,
      preferences: row.preferences,
      syncVersion: row.syncVersion,
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
    })),
  };
}
