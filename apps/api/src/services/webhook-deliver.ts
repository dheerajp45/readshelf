import { prisma } from "../db.js";
import { decryptSecret } from "./crypto-secret.js";
import {
  WEBHOOK_DELIVERY_TIMEOUT_MS,
  WEBHOOK_MAX_ATTEMPTS,
  webhookBackoffMs,
} from "./m5-limits.js";
import { assertWebhookUrlSafeToFetch } from "./ssrf.js";
import { buildWebhookHeaders } from "./webhook-sign.js";

export type DeliveryResult = {
  ok: boolean;
  statusCode: number | null;
  error: string | null;
};

/** POST one outbox row. Updates outbox + writes a delivery log. */
export async function deliverOutboxRow(outboxId: string): Promise<DeliveryResult> {
  const row = await prisma.webhookOutbox.findUnique({
    where: { id: outboxId },
    include: {
      endpoint: true,
      event: true,
    },
  });
  if (!row || row.status !== "pending") {
    return { ok: false, statusCode: null, error: "Not pending" };
  }
  if (!row.endpoint.enabled) {
    await prisma.webhookOutbox.update({
      where: { id: outboxId },
      data: { status: "failed", lastError: "Endpoint disabled", attempts: { increment: 1 } },
    });
    return { ok: false, statusCode: null, error: "Endpoint disabled" };
  }

  const attempt = row.attempts + 1;
  const bodyObj = {
    id: row.event.id,
    type: row.event.type,
    userId: row.event.userId,
    bookId: row.event.bookId,
    createdAt: row.event.createdAt.toISOString(),
    payload: row.event.payload,
  };
  const body = JSON.stringify(bodyObj);

  let result: DeliveryResult;
  try {
    await assertWebhookUrlSafeToFetch(row.endpoint.url);
    const secret = decryptSecret(row.endpoint.secretEncrypted);
    const headers = buildWebhookHeaders({
      body,
      secret,
      deliveryId: row.id,
      eventId: row.event.id,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), WEBHOOK_DELIVERY_TIMEOUT_MS);
    try {
      const res = await fetch(row.endpoint.url, {
        method: "POST",
        headers,
        body,
        redirect: "error",
        signal: controller.signal,
      });
      const ok = res.status >= 200 && res.status < 300;
      result = {
        ok,
        statusCode: res.status,
        error: ok ? null : `HTTP ${res.status}`,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.name === "AbortError"
          ? "Delivery timed out"
          : error.message
        : "Delivery failed";
    result = { ok: false, statusCode: null, error: message };
  }

  await prisma.$transaction(async (tx) => {
    await tx.webhookDeliveryLog.create({
      data: {
        outboxId: row.id,
        endpointId: row.endpointId,
        attempt,
        statusCode: result.statusCode,
        error: result.error,
      },
    });

    if (result.ok) {
      await tx.webhookOutbox.update({
        where: { id: row.id },
        data: { status: "delivered", attempts: attempt, lastError: null },
      });
      return;
    }

    if (attempt >= WEBHOOK_MAX_ATTEMPTS) {
      await tx.webhookOutbox.update({
        where: { id: row.id },
        data: { status: "failed", attempts: attempt, lastError: result.error },
      });
      return;
    }

    await tx.webhookOutbox.update({
      where: { id: row.id },
      data: {
        attempts: attempt,
        lastError: result.error,
        nextAttemptAt: new Date(Date.now() + webhookBackoffMs(attempt)),
      },
    });
  });

  return result;
}
