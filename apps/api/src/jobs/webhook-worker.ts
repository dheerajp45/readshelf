import { prisma } from "../db.js";
import { deliverOutboxRow } from "../services/webhook-deliver.js";

/**
 * In-process webhook outbox drain (D089). Sleeps with the host; outbox keeps rows.
 * Shares the Express process with cleanup (D088).
 */
const INTERVAL_MS = 15_000;
const BATCH = 20;

let running = false;

export async function runWebhookWorkerOnce(): Promise<number> {
  const due = await prisma.webhookOutbox.findMany({
    where: {
      status: "pending",
      nextAttemptAt: { lte: new Date() },
    },
    orderBy: { nextAttemptAt: "asc" },
    take: BATCH,
    select: { id: true },
  });

  for (const row of due) {
    try {
      await deliverOutboxRow(row.id);
    } catch (error) {
      console.error("[webhooks] deliver failed", row.id, error);
    }
  }
  return due.length;
}

export function startWebhookWorker(): () => void {
  const tick = async () => {
    if (running) {return;}
    running = true;
    try {
      const n = await runWebhookWorkerOnce();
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
  return () => clearInterval(timer);
}
