import { describe, expect, it, vi } from "vitest";
import { AppError } from "../src/errors.js";
import {
  CHECKPOINT_GAP_MS,
  checkpointReadingSession,
  endReadingSession,
  startReadingSession,
} from "../src/services/reading-sessions.js";

type Row = {
  id: string;
  userId: string;
  bookId: string;
  deviceId: string | null;
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number | null;
  lastConfirmedAt: Date | null;
  checkpointSeq: number;
  clientSessionKey: string | null;
};

vi.mock("../src/services/events.js", () => ({
  recordEvent: vi.fn(async () => undefined),
}));

import { recordEvent } from "../src/services/events.js";

function createTx() {
  const sessions = new Map<string, Row>();
  const byKey = new Map<string, string>();

  const tx = {
    async $queryRaw(strings: TemplateStringsArray, ...values: Array<unknown>) {
      const sql = strings.join("?");
      if (sql.includes('FROM "User"')) {
        return [{ id: values[0] }];
      }
      if (sql.includes('FROM "ReadingSession"')) {
        const id = String(values[0]);
        const row = sessions.get(id);
        return row ? [row] : [];
      }
      return [];
    },
    readingSession: {
      async findUnique(args: {
        where: { id?: string; userId_clientSessionKey?: { userId: string; clientSessionKey: string } };
      }) {
        if (args.where.id) {
          return sessions.get(args.where.id) ?? null;
        }
        const key = args.where.userId_clientSessionKey;
        if (!key) {
          return null;
        }
        const id = byKey.get(`${key.userId}:${key.clientSessionKey}`);
        return id ? (sessions.get(id) ?? null) : null;
      },
      async create(args: { data: Omit<Row, "id" | "endedAt"> & { endedAt?: null } }) {
        const id = crypto.randomUUID();
        const row: Row = {
          id,
          userId: args.data.userId,
          bookId: args.data.bookId,
          deviceId: args.data.deviceId ?? null,
          startedAt: args.data.startedAt,
          endedAt: null,
          durationSeconds: args.data.durationSeconds ?? null,
          lastConfirmedAt: args.data.lastConfirmedAt ?? null,
          checkpointSeq: args.data.checkpointSeq ?? 0,
          clientSessionKey: args.data.clientSessionKey ?? null,
        };
        sessions.set(id, row);
        if (row.clientSessionKey) {
          byKey.set(`${row.userId}:${row.clientSessionKey}`, id);
        }
        return row;
      },
      async update(args: { where: { id: string }; data: Partial<Row> }) {
        const row = sessions.get(args.where.id);
        if (!row) {
          throw new Error("missing");
        }
        const next = { ...row, ...args.data };
        sessions.set(row.id, next);
        return next;
      },
    },
  };

  return { tx: tx as never, sessions, recordEvent: recordEvent as ReturnType<typeof vi.fn> };
}

describe("startReadingSession", () => {
  it("is idempotent for the same clientSessionKey and book", async () => {
    const { tx, recordEvent: events } = createTx();
    const key = crypto.randomUUID();
    const first = await startReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      clientSessionKey: key,
    });
    const second = await startReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      clientSessionKey: key,
    });
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.session.id).toBe(first.session.id);
    expect(events).toHaveBeenCalledTimes(1);
  });

  it("rejects the same clientSessionKey on a different book", async () => {
    const { tx } = createTx();
    const key = crypto.randomUUID();
    await startReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      clientSessionKey: key,
    });
    try {
      await startReadingSession(tx, {
        userId: "user-1",
        bookId: "book-2",
        clientSessionKey: key,
      });
      expect.unreachable("expected SESSION_KEY_CONFLICT");
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("SESSION_KEY_CONFLICT");
    }
  });
});

describe("checkpointReadingSession", () => {
  it("ignores stale and duplicate sequences", async () => {
    const { tx } = createTx();
    const { session } = await startReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      clientSessionKey: crypto.randomUUID(),
    });
    const first = await checkpointReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      sessionId: session.id,
      sequence: 1,
    });
    expect(first.advanced).toBe(true);
    const stale = await checkpointReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      sessionId: session.id,
      sequence: 1,
    });
    expect(stale.advanced).toBe(false);
    expect(stale.session.checkpointSeq).toBe(1);
  });

  it("closes for gaps over 90 seconds without crediting the gap", async () => {
    const { tx, sessions, recordEvent: events } = createTx();
    const { session } = await startReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      clientSessionKey: crypto.randomUUID(),
    });
    const row = sessions.get(session.id)!;
    const last = new Date(Date.now() - CHECKPOINT_GAP_MS - 1000);
    row.lastConfirmedAt = last;
    row.startedAt = new Date(last.getTime() - 60_000);

    const result = await checkpointReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      sessionId: session.id,
      sequence: 1,
    });
    expect(result.closedForGap).toBe(true);
    expect(result.session.endedAt?.getTime()).toBe(last.getTime());
    expect(result.session.durationSeconds).toBe(60);
    expect(events).toHaveBeenCalledWith(
      expect.objectContaining({ type: "session.ended" }),
      tx,
    );
  });
});

describe("endReadingSession", () => {
  it("emits session.ended once when ending twice", async () => {
    const { tx, recordEvent: events } = createTx();
    const { session } = await startReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      clientSessionKey: crypto.randomUUID(),
    });
    events.mockClear();
    const first = await endReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      sessionId: session.id,
    });
    const second = await endReadingSession(tx, {
      userId: "user-1",
      bookId: "book-1",
      sessionId: session.id,
    });
    expect(first.ended).toBe(true);
    expect(second.ended).toBe(false);
    expect(events).toHaveBeenCalledTimes(1);
    expect(events).toHaveBeenCalledWith(
      expect.objectContaining({ type: "session.ended" }),
      tx,
    );
  });
});
