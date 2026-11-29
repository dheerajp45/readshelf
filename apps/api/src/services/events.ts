import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";

export type ActivityType =
  | "progress.updated"
  | "highlight.created"
  | "highlight.updated"
  | "highlight.deleted"
  | "bookmark.created"
  | "bookmark.updated"
  | "bookmark.deleted"
  | "note.created"
  | "note.updated"
  | "note.deleted"
  | "offline_log.created"
  | "session.started"
  | "session.ended";

/** Append an activity event (D043). Webhook outbox comes in milestone 5. */
export async function recordEvent(
  args: {
    userId: string;
    bookId?: string | null;
    deviceId?: string | null;
    type: ActivityType;
    payload: Prisma.InputJsonValue;
    idempotencyKey?: string | null;
  },
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.activityEvent.create({
    data: {
      userId: args.userId,
      bookId: args.bookId ?? null,
      deviceId: args.deviceId ?? null,
      type: args.type,
      payload: args.payload,
      idempotencyKey: args.idempotencyKey ?? null,
    },
  });
}
