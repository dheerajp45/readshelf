/**
 * The day a book was first finished (D129). Call inside the transaction that saved the progress,
 * after `lockUser`. Moving back never clears it; only correcting the log that set it can.
 */

import type { Prisma } from "../generated/prisma/client.js";

/** Same rule as the library's "Complete" (D110). */
export function isFinishedPercent(percentComplete: number): boolean {
  return percentComplete >= 100;
}

/** Remember the first time the furthest point is at the end. Later finishes change nothing. */
export async function markBookFinished(
  tx: Prisma.TransactionClient,
  args: { userId: string; bookId: string; percentComplete: number; finishedAt: Date },
): Promise<void> {
  if (!isFinishedPercent(args.percentComplete)) {
    return;
  }
  await tx.book.updateMany({
    where: { id: args.bookId, userId: args.userId, finishedAt: null },
    data: { finishedAt: args.finishedAt },
  });
}

type LogReach = { loggedAt: Date; percentComplete: number };

/**
 * After a paper log was edited or deleted: a finish that came from that log follows the correction.
 * It moves with the log's date, or goes away when the book no longer reached the end.
 */
export async function correctBookFinish(
  tx: Prisma.TransactionClient,
  args: { userId: string; bookId: string; before: LogReach; after: LogReach | null },
): Promise<void> {
  const { userId, bookId, before, after } = args;
  const book = await tx.book.findFirst({
    where: { id: bookId, userId },
    select: { finishedAt: true, progress: { select: { percentComplete: true } } },
  });
  if (!book) {
    return;
  }
  const next = finishAfterCorrection({
    finishedAt: book.finishedAt,
    furthestPercent: book.progress?.percentComplete ?? 0,
    before,
    after,
  });
  if (next?.getTime() !== book.finishedAt?.getTime()) {
    await tx.book.updateMany({ where: { id: bookId, userId }, data: { finishedAt: next } });
  }
}

export function finishAfterCorrection(args: {
  finishedAt: Date | null;
  /** Library percent after the correction was applied */
  furthestPercent: number;
  before: LogReach;
  after: LogReach | null;
}): Date | null {
  const { finishedAt, before, after } = args;
  const reachesEnd = after !== null && isFinishedPercent(after.percentComplete);
  if (finishedAt === null) {
    return reachesEnd ? after.loggedAt : null;
  }
  const cameFromThisLog =
    isFinishedPercent(before.percentComplete) &&
    finishedAt.getTime() === before.loggedAt.getTime();
  if (!cameFromThisLog) {
    return finishedAt;
  }
  if (reachesEnd) {
    return after.loggedAt;
  }
  return isFinishedPercent(args.furthestPercent) ? finishedAt : null;
}
