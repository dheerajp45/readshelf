import { prisma } from "../db.js";
import { env } from "../env.js";
import { WEBHOOK_CONCURRENCY, WEBHOOK_CONCURRENCY_PER_USER } from "../services/m5-limits.js";
import { deliverOutboxRow } from "../services/webhook-deliver.js";
import type { SendWebhook } from "../services/webhook-deliver.js";

/**
 * In-process webhook outbox drain (D089). Sleeps with the host; outbox keeps rows.
 * Shares the Express process with cleanup (D088).
 */
const INTERVAL_MS = 15_000;
const MAX_PER_RUN = 500;
const CANDIDATES = 200;

export type DueRow = { id: string; endpointId: string; userId: string };

function countInFlight(inFlight: Iterable<DueRow>) {
  const busyEndpoints = new Set<string>();
  const perUser = new Map<string, number>();
  for (const row of inFlight) {
    busyEndpoints.add(row.endpointId);
    perUser.set(row.userId, (perUser.get(row.userId) ?? 0) + 1);
  }
  return { busyEndpoints, perUser };
}

/** Next row to send: users with the fewest deliveries in flight first, then whoever waited longest. */
export function chooseNext(
  due: Array<DueRow>,
  inFlight: Iterable<DueRow>,
  lastServed: ReadonlyMap<string, number>,
): DueRow | null {
  const { busyEndpoints, perUser } = countInFlight(inFlight);
  let best: { row: DueRow; active: number; served: number } | null = null;
  for (const row of due) {
    const active = perUser.get(row.userId) ?? 0;
    if (busyEndpoints.has(row.endpointId) || active >= WEBHOOK_CONCURRENCY_PER_USER) {continue;}
    const served = lastServed.get(row.userId) ?? 0;
    if (!best || active < best.active || (active === best.active && served < best.served)) {
      best = { row, active, served };
    }
  }
  return best?.row ?? null;
}

/** The oldest due row of each endpoint, a few endpoints per user, so one backlog can't fill the list. */
async function findDue(busyEndpoints: Array<string>, busyUsers: Array<string>): Promise<Array<DueRow>> {
  const now = new Date().toISOString();
  return prisma.$queryRaw<Array<DueRow>>`
    WITH "oldest" AS (
      SELECT DISTINCT ON (o."endpointId") o."id", o."endpointId", e."userId", o."nextAttemptAt"
      FROM "WebhookOutbox" o
      JOIN "WebhookEndpoint" e ON e."id" = o."endpointId"
      WHERE o."status" = 'pending'
        AND o."nextAttemptAt" <= ${now}::timestamp
        AND o."endpointId"::text <> ALL(${busyEndpoints}::text[])
        AND e."userId"::text <> ALL(${busyUsers}::text[])
      ORDER BY o."endpointId", o."nextAttemptAt", o."createdAt"
    ), "ranked" AS (
      SELECT *, row_number() OVER (PARTITION BY "userId" ORDER BY "nextAttemptAt") AS "rank" FROM "oldest"
    )
    SELECT "id", "endpointId", "userId" FROM "ranked"
    WHERE "rank" <= ${WEBHOOK_CONCURRENCY_PER_USER}
    ORDER BY "rank", "nextAttemptAt"
    LIMIT ${CANDIDATES}`;
}

/** Send everything that is due, several at a time. A free slot is refilled at once. */
export async function runWebhookWorkerOnce(
  options: { send?: SendWebhook; signal?: AbortSignal } = {},
): Promise<number> {
  if (!env.WEBHOOKS_ENABLED) {return 0;}
  const inFlight = new Map<Promise<void>, DueRow>();
  const lastServed = new Map<string, number>();
  let started = 0;
  let broken = false;

  const start = (row: DueRow) => {
    started += 1;
    lastServed.set(row.userId, started);
    const job: Promise<void> = deliverOutboxRow(row.id, options.send)
      .then(() => undefined)
      .catch((error: unknown) => {
        broken = true; // database trouble: stop here, the next tick tries again
        console.error("[webhooks] deliver failed", row.id, error);
      })
      .finally(() => {
        inFlight.delete(job);
      });
    inFlight.set(job, row);
  };

  try {
    while (!broken && !options.signal?.aborted && started < MAX_PER_RUN) {
      const { busyEndpoints, perUser } = countInFlight(inFlight.values());
      const busyUsers = [...perUser].flatMap(([id, n]) => (n >= WEBHOOK_CONCURRENCY_PER_USER ? [id] : []));
      const due = await findDue([...busyEndpoints], busyUsers);
      while (inFlight.size < WEBHOOK_CONCURRENCY && started < MAX_PER_RUN) {
        const next = chooseNext(due, inFlight.values(), lastServed);
        if (!next) {break;}
        due.splice(due.indexOf(next), 1);
        start(next);
      }
      if (inFlight.size === 0) {break;}
      await Promise.race(inFlight.keys());
    }
  } finally {
    await Promise.all(inFlight.keys());
  }
  return started;
}

export function startWebhookWorker(): () => void {
  if (!env.WEBHOOKS_ENABLED) {return () => undefined;}
  const controller = new AbortController();
  let running = false;

  const tick = async () => {
    if (running) {return;}
    running = true;
    try {
      const n = await runWebhookWorkerOnce({ signal: controller.signal });
      if (n > 0) {console.log(`[webhooks] processed ${n} outbox row(s)`);}
    } catch (error) {
      console.error("[webhooks] worker tick failed", error);
    } finally {
      running = false;
    }
  };

  void tick();
  const timer = setInterval(tick, INTERVAL_MS);
  timer.unref?.();
  return () => {
    clearInterval(timer);
    controller.abort();
  };
}
