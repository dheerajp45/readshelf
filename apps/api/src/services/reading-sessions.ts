/**
 * Checkpointed reading sessions (D109).
 * Server timestamps only; credit lastConfirmedAt; gaps > 150s close the session.
 * Mutations serialize on user (start) or session row (checkpoint/end).
 */

import type { Prisma } from "../generated/prisma/client.js";
import { AppError } from "../errors.js";
import { recordEvent } from "./events.js";

/** Check-ins come every 60 s, so one can be missed without ending the session. */
export const CHECKPOINT_GAP_MS = 150_000;

type Tx = Prisma.TransactionClient;

export type SessionPublic = {
  id: string;
  bookId: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number | null;
  lastConfirmedAt: Date | null;
  checkpointSeq: number;
  clientSessionKey: string | null;
};

type SessionRow = {
  id: string;
  userId: string;
  bookId: string;
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number | null;
  lastConfirmedAt: Date | null;
  checkpointSeq: number;
  clientSessionKey: string | null;
};

function publicSession(row: SessionRow): SessionPublic {
  return {
    id: row.id,
    bookId: row.bookId,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    durationSeconds: row.durationSeconds,
    lastConfirmedAt: row.lastConfirmedAt,
    checkpointSeq: row.checkpointSeq,
    clientSessionKey: row.clientSessionKey,
  };
}

function durationFrom(startedAt: Date, confirmedAt: Date): number {
  return Math.max(0, Math.floor((confirmedAt.getTime() - startedAt.getTime()) / 1000));
}

/** Serialize starts for one account (client-session-key races). */
async function lockUser(tx: Tx, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
}

/** Serialize checkpoint/end for one session row. */
async function lockSession(
  tx: Tx,
  sessionId: string,
  userId: string,
  bookId: string,
): Promise<SessionRow | null> {
  const rows = await tx.$queryRaw<Array<SessionRow>>`
    SELECT
      id, "userId", "bookId", "startedAt", "endedAt", "durationSeconds",
      "lastConfirmedAt", "checkpointSeq", "clientSessionKey"
    FROM "ReadingSession"
    WHERE id = ${sessionId}::uuid AND "userId" = ${userId}::uuid AND "bookId" = ${bookId}::uuid
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

export async function startReadingSession(
  tx: Tx,
  args: {
    userId: string;
    bookId: string;
    deviceId?: string | null;
    clientSessionKey?: string | null;
    idempotencyKey?: string | null;
  },
): Promise<{ session: SessionPublic; created: boolean }> {
  await lockUser(tx, args.userId);
  const now = new Date();

  if (args.clientSessionKey) {
    const existing = await tx.readingSession.findUnique({
      where: {
        userId_clientSessionKey: {
          userId: args.userId,
          clientSessionKey: args.clientSessionKey,
        },
      },
    });
    if (existing) {
      if (existing.bookId !== args.bookId) {
        throw new AppError(
          409,
          "SESSION_KEY_CONFLICT",
          "That reading session key is already used for another book.",
        );
      }
      // Idempotent retry of start — return the same row without a second webhook.
      return { session: publicSession(existing), created: false };
    }
  }

  const row = await tx.readingSession.create({
    data: {
      userId: args.userId,
      bookId: args.bookId,
      deviceId: args.deviceId ?? null,
      clientSessionKey: args.clientSessionKey ?? null,
      startedAt: now,
      lastConfirmedAt: now,
      checkpointSeq: 0,
      durationSeconds: 0,
    },
  });

  await recordEvent(
    {
      userId: args.userId,
      bookId: args.bookId,
      type: "session.started",
      payload: { sessionId: row.id },
      idempotencyKey: args.idempotencyKey ?? undefined,
    },
    tx,
  );

  return { session: publicSession(row), created: true };
}

export async function checkpointReadingSession(
  tx: Tx,
  args: {
    userId: string;
    bookId: string;
    sessionId: string;
    /** Client-monotonic sequence; must be > stored seq to advance credit. */
    sequence: number;
  },
): Promise<{ session: SessionPublic; advanced: boolean; closedForGap: boolean }> {
  const row = await lockSession(tx, args.sessionId, args.userId, args.bookId);
  if (!row || row.userId !== args.userId || row.bookId !== args.bookId) {
    throw new AppError(
      404,
      "SESSION_NOT_FOUND",
      "That reading session wasn't found or already ended.",
    );
  }

  if (row.endedAt) {
    return { session: publicSession(row), advanced: false, closedForGap: false };
  }

  if (args.sequence <= row.checkpointSeq) {
    return { session: publicSession(row), advanced: false, closedForGap: false };
  }

  const now = new Date();
  const last = row.lastConfirmedAt ?? row.startedAt;
  const gap = now.getTime() - last.getTime();

  if (gap > CHECKPOINT_GAP_MS) {
    const durationSeconds = durationFrom(row.startedAt, last);
    const closed = await tx.readingSession.update({
      where: { id: row.id },
      data: {
        endedAt: last,
        durationSeconds,
        // Do not advance credited time; still record the seq so retries stay idempotent.
        checkpointSeq: args.sequence,
      },
    });
    await recordEvent(
      {
        userId: args.userId,
        bookId: args.bookId,
        type: "session.ended",
        payload: { sessionId: closed.id, durationSeconds, reason: "gap" },
      },
      tx,
    );
    return { session: publicSession(closed), advanced: false, closedForGap: true };
  }

  const durationSeconds = durationFrom(row.startedAt, now);
  const updated = await tx.readingSession.update({
    where: { id: row.id },
    data: {
      lastConfirmedAt: now,
      checkpointSeq: args.sequence,
      durationSeconds,
    },
  });
  return { session: publicSession(updated), advanced: true, closedForGap: false };
}

export async function endReadingSession(
  tx: Tx,
  args: {
    userId: string;
    bookId: string;
    sessionId: string;
    idempotencyKey?: string | null;
  },
): Promise<{ session: SessionPublic; ended: boolean }> {
  const row = await lockSession(tx, args.sessionId, args.userId, args.bookId);
  if (!row || row.userId !== args.userId || row.bookId !== args.bookId) {
    throw new AppError(
      404,
      "SESSION_NOT_FOUND",
      "That reading session wasn't found or already ended.",
    );
  }

  if (row.endedAt) {
    // Already ended — no second webhook.
    return { session: publicSession(row), ended: false };
  }

  const now = new Date();
  const last = row.lastConfirmedAt ?? row.startedAt;
  const withinGap = now.getTime() - last.getTime() <= CHECKPOINT_GAP_MS;
  const confirmedAt = withinGap ? now : last;
  const durationSeconds = durationFrom(row.startedAt, confirmedAt);

  const updated = await tx.readingSession.update({
    where: { id: row.id },
    data: {
      endedAt: confirmedAt,
      lastConfirmedAt: confirmedAt,
      durationSeconds,
    },
  });

  await recordEvent(
    {
      userId: args.userId,
      bookId: args.bookId,
      type: "session.ended",
      payload: { sessionId: updated.id, durationSeconds },
      idempotencyKey: args.idempotencyKey ?? undefined,
    },
    tx,
  );

  return { session: publicSession(updated), ended: true };
}
