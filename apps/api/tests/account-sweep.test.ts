import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Delayed account-deletion sweep (D094): a presigned book PUT can still land after the account
 * is deleted. A queued `users/<id>/` row makes the cleanup job sweep that prefix again once every
 * upload link has expired. In-memory database and storage mocks.
 */
type QueueRow = { id: string; storageKey: string; attempts: number; lastError: string | null; nextAttemptAt: Date };

const { queue, storage } = vi.hoisted(() => ({
  queue: [] as Array<QueueRow>,
  storage: { objects: new Set<string>(), failList: false },
}));

vi.mock("../src/storage.js", () => ({
  isStorageConfigured: () => true,
  deleteObject: vi.fn(async (key: string) => {
    storage.objects.delete(key);
  }),
  async *listObjectKeys(prefix: string) {
    if (storage.failList) {throw new Error("storage unavailable");}
    for (const key of Array.from(storage.objects)) {
      if (key.startsWith(prefix)) {yield key;}
    }
  },
}));

vi.mock("../src/db.js", () => {
  let nextId = 0;
  const prisma = {
    pendingUpload: { findMany: vi.fn(async () => []), deleteMany: vi.fn() },
    idempotencyRecord: { deleteMany: vi.fn(async () => ({ count: 0 })) },
    activityEvent: { deleteMany: vi.fn(async () => ({ count: 0 })) },
    session: { deleteMany: vi.fn(async () => ({ count: 0 })) },
    verification: { deleteMany: vi.fn(async () => ({ count: 0 })) },
    device: { deleteMany: vi.fn(async () => ({ count: 0 })) },
    pendingObjectDelete: {
      upsert: vi.fn(
        async ({ where, create, update }: { where: { storageKey: string }; create: Partial<QueueRow>; update: Partial<QueueRow> }) => {
          const row = queue.find((r) => r.storageKey === where.storageKey);
          if (row) {
            Object.assign(row, update);
            return row;
          }
          const created: QueueRow = {
            id: String(++nextId),
            storageKey: where.storageKey,
            attempts: 0,
            lastError: null,
            nextAttemptAt: new Date(),
            ...create,
          };
          queue.push(created);
          return created;
        },
      ),
      findMany: vi.fn(async ({ where }: { where: { nextAttemptAt: { lte: Date } } }) =>
        queue
          .filter((r) => r.nextAttemptAt.getTime() <= where.nextAttemptAt.lte.getTime())
          .sort((a, b) => a.nextAttemptAt.getTime() - b.nextAttemptAt.getTime()),
      ),
      deleteMany: vi.fn(async ({ where }: { where: { id: string } }) => {
        queue.splice(queue.findIndex((r) => r.id === where.id), 1);
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<QueueRow> }) => {
        Object.assign(queue.find((r) => r.id === where.id)!, data);
      }),
    },
  };
  return { prisma };
});

import { runCleanupOnce } from "../src/jobs/cleanup.js";
import { isUserSweepKey, scheduleDelayedUserSweep, sweepUserObjects } from "../src/services/books.js";
import { ACCOUNT_RESWEEP_DELAY_MS, UPLOAD_URL_TTL_SECONDS } from "../src/services/limits.js";

const ALICE = "11111111-1111-4111-8111-111111111111";
const ALICE_ISH = "11111111-1111-4111-8111-1111111111112"; // same prefix text, different user
const BOB = "22222222-2222-4222-8222-222222222222";
const deletedAt = new Date("2026-12-24T10:00:00Z");
const at = (ms: number) => new Date(deletedAt.getTime() + ms);

beforeEach(() => {
  queue.length = 0;
  storage.objects.clear();
  storage.failList = false;
});

describe("delayed account-deletion sweep", () => {
  it("waits until every upload link has expired", () => {
    expect(ACCOUNT_RESWEEP_DELAY_MS).toBeGreaterThan(UPLOAD_URL_TTL_SECONDS * 1000);
  });

  it("removes a book file whose presigned PUT finished after the account was deleted", async () => {
    // Account deletion: immediate sweep finds nothing, then the third pass is queued.
    expect(await sweepUserObjects(ALICE)).toBe(0);
    await scheduleDelayedUserSweep(ALICE, deletedAt);
    expect(queue).toEqual([
      expect.objectContaining({ storageKey: `users/${ALICE}/`, nextAttemptAt: at(ACCOUNT_RESWEEP_DELAY_MS) }),
    ]);

    // The browser's upload (link still valid) lands after the sweep.
    storage.objects.add(`users/${ALICE}/books/late.pdf`);
    storage.objects.add(`users/${BOB}/books/keep.pdf`);

    // Not due yet: the late file stays, the queued sweep stays.
    await runCleanupOnce(at(UPLOAD_URL_TTL_SECONDS * 1000));
    expect(storage.objects.has(`users/${ALICE}/books/late.pdf`)).toBe(true);
    expect(queue).toHaveLength(1);

    // Due: only that user's prefix is swept, and the queue row is done.
    await runCleanupOnce(at(ACCOUNT_RESWEEP_DELAY_MS));
    expect([...storage.objects]).toEqual([`users/${BOB}/books/keep.pdf`]);
    expect(queue).toHaveLength(0);
  });

  it("retries with backoff when storage is unavailable", async () => {
    await scheduleDelayedUserSweep(ALICE, deletedAt);
    storage.objects.add(`users/${ALICE}/books/late.pdf`);
    storage.failList = true;

    await runCleanupOnce(at(ACCOUNT_RESWEEP_DELAY_MS));
    expect(queue[0]).toMatchObject({ attempts: 1, lastError: "storage unavailable" });
    expect(queue[0]!.nextAttemptAt.getTime()).toBeGreaterThan(at(ACCOUNT_RESWEEP_DELAY_MS).getTime());
    expect(storage.objects.size).toBe(1);

    storage.failList = false;
    await runCleanupOnce(queue[0]!.nextAttemptAt);
    expect(storage.objects.size).toBe(0);
    expect(queue).toHaveLength(0);
  });

  it("never widens the sweep beyond the deleted user's exact prefix", async () => {
    storage.objects.add(`users/${ALICE_ISH}/books/other.pdf`);
    await scheduleDelayedUserSweep(ALICE, deletedAt);
    await runCleanupOnce(at(ACCOUNT_RESWEEP_DELAY_MS));
    expect(storage.objects.has(`users/${ALICE_ISH}/books/other.pdf`)).toBe(true);

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await scheduleDelayedUserSweep("not-a-user-id", deletedAt);
    warn.mockRestore();
    expect(queue).toHaveLength(0);
    expect(isUserSweepKey("users/")).toBe(false);
    expect(isUserSweepKey(`users/${ALICE}/books/x.pdf`)).toBe(false);
  });
});
