import { Router } from "express";
import { z } from "zod";
import { AppError } from "../errors.js";
import { mutationLimiter, webhookTestLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession, requireVerifiedEmail } from "../middleware/session.js";
import { prisma } from "../db.js";
import { env } from "../env.js";
import type { Prisma } from "../generated/prisma/client.js";
import { encryptSecret, generateWebhookSecret } from "../services/crypto-secret.js";
import {
  ALL_WEBHOOK_EVENT_TYPES,
  MAX_WEBHOOK_ENDPOINTS,
  WEBHOOK_SECRET_OVERLAP_MS,
  isWebhookEventType,
} from "../services/m5-limits.js";
import { assertHttpsWebhookUrl } from "../services/ssrf.js";
import { deliverClaimedRow, failPendingRows, newLease } from "../services/webhook-deliver.js";

export const webhooksRouter = Router();
webhooksRouter.use(requireSession);

const createBody = z.object({
  url: z.string().url().max(2000),
  subscribedTypes: z.array(z.string()).min(1).max(ALL_WEBHOOK_EVENT_TYPES.length),
});

const patchBody = z.object({
  url: z.string().url().max(2000).optional(),
  subscribedTypes: z.array(z.string()).min(1).max(ALL_WEBHOOK_EVENT_TYPES.length).optional(),
  enabled: z.boolean().optional(),
});

function normalizeTypes(types: Array<string>) {
  const unique = [...new Set(types)];
  for (const t of unique) {
    if (!isWebhookEventType(t)) {
      throw new AppError(400, "VALIDATION_ERROR", `Unknown event type: ${t}`);
    }
  }
  return unique;
}

function publicEndpoint(
  row: {
    id: string;
    url: string;
    subscribedTypes: Array<string>;
    enabled: boolean;
    disabledReason: string | null;
    createdAt: Date;
    updatedAt: Date;
  },
  secretOnce?: string,
) {
  return {
    id: row.id,
    url: row.url,
    subscribedTypes: row.subscribedTypes,
    enabled: row.enabled,
    disabledReason: row.disabledReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(secretOnce ? { secret: secretOnce } : {}),
  };
}

type Tx = Prisma.TransactionClient;

const notFound = () => new AppError(404, "WEBHOOK_NOT_FOUND", "That webhook isn't in your account.");

/** Run with the user's webhooks locked, so parallel requests can't pass the limit or undo each other. */
function withUserLock<T>(userId: string, run: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
    return run(tx);
  }, { maxWait: 10_000, timeout: 10_000 });
}

webhooksRouter.get("/", async (req, res) => {
  if (!env.WEBHOOKS_ENABLED) {
    res.json({ enabled: false, endpoints: [] });
    return;
  }
  const user = currentUser(req);
  const rows = await prisma.webhookEndpoint.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  res.json({ enabled: true, endpoints: rows.map((r) => publicEndpoint(r)) });
});

/** Everything below needs the feature switched on. */
webhooksRouter.use((_req, _res, next) => {
  next(env.WEBHOOKS_ENABLED ? undefined : new AppError(403, "WEBHOOKS_OFF", "Webhooks aren't available right now."));
});

webhooksRouter.get("/event-types", (_req, res) => {
  res.json({ types: ALL_WEBHOOK_EVENT_TYPES });
});

webhooksRouter.post("/", mutationLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const body = createBody.parse(req.body);
  assertHttpsWebhookUrl(body.url);
  const subscribedTypes = normalizeTypes(body.subscribedTypes);

  const secret = generateWebhookSecret();
  const row = await withUserLock(user.id, async (tx) => {
    const count = await tx.webhookEndpoint.count({ where: { userId: user.id } });
    if (count >= MAX_WEBHOOK_ENDPOINTS) {
      throw new AppError(
        409,
        "LIMIT_REACHED",
        `You can have at most ${MAX_WEBHOOK_ENDPOINTS} webhook endpoints. Remove one to add another.`,
      );
    }
    return tx.webhookEndpoint.create({
      data: {
        userId: user.id,
        url: body.url,
        secretEncrypted: encryptSecret(secret),
        subscribedTypes,
      },
    });
  });
  res.status(201).json({ endpoint: publicEndpoint(row, secret) });
});

webhooksRouter.patch("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const body = patchBody.parse(req.body);
  if (body.url) {assertHttpsWebhookUrl(body.url);}
  const subscribedTypes = body.subscribedTypes ? normalizeTypes(body.subscribedTypes) : undefined;

  const row = await withUserLock(user.id, async (tx) => {
    const existing = await tx.webhookEndpoint.findFirst({ where: { id, userId: user.id } });
    if (!existing) {throw notFound();}
    const turnedOn = body.enabled === true && !existing.enabled;
    const turnedOff = body.enabled === false && existing.enabled;
    const moved = body.url !== undefined && body.url !== existing.url;

    const updated = await tx.webhookEndpoint.update({
      where: { id },
      data: {
        ...(body.url ? { url: body.url } : {}),
        ...(subscribedTypes ? { subscribedTypes } : {}),
        ...(turnedOn ? { enabled: true, disabledReason: null } : {}),
        ...(turnedOff ? { enabled: false } : {}),
        // A new address or a fresh start isn't blamed for old failures
        ...(turnedOn || moved ? { consecutiveFailures: 0 } : {}),
      },
    });
    if (turnedOff) {await failPendingRows(tx, id);}
    return updated;
  });
  res.json({ endpoint: publicEndpoint(row) });
});

webhooksRouter.post("/:id/rotate-secret", mutationLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const secret = generateWebhookSecret();
  const row = await withUserLock(user.id, async (tx) => {
    const existing = await tx.webhookEndpoint.findFirst({ where: { id, userId: user.id } });
    if (!existing) {throw notFound();}
    return tx.webhookEndpoint.update({
      where: { id },
      data: {
        // The old secret keeps signing for a day (D061)
        secondarySecretEncrypted: existing.secretEncrypted,
        secondarySecretExpiresAt: new Date(Date.now() + WEBHOOK_SECRET_OVERLAP_MS),
        secretEncrypted: encryptSecret(secret),
      },
    });
  });
  res.json({ endpoint: publicEndpoint(row, secret) });
});

webhooksRouter.delete("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const result = await prisma.webhookEndpoint.deleteMany({ where: { id, userId: user.id } });
  if (result.count === 0) {
    throw notFound();
  }
  res.status(204).end();
});

webhooksRouter.get("/:id/deliveries", async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const existing = await prisma.webhookEndpoint.findFirst({ where: { id, userId: user.id } });
  if (!existing) {throw notFound();}

  const [outbox, logs] = await Promise.all([
    prisma.webhookOutbox.findMany({
      where: { endpointId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { event: { select: { type: true, createdAt: true } } },
    }),
    prisma.webhookDeliveryLog.findMany({
      where: { endpointId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  res.json({
    outbox: outbox.map((o) => ({
      id: o.id,
      status: o.status,
      attempts: o.attempts,
      nextAttemptAt: o.nextAttemptAt.toISOString(),
      lastError: o.lastError,
      eventType: o.event.type,
      eventAt: o.event.createdAt.toISOString(),
      createdAt: o.createdAt.toISOString(),
    })),
    attempts: logs.map((l) => ({
      id: l.id,
      outboxId: l.outboxId,
      attempt: l.attempt,
      statusCode: l.statusCode,
      error: l.error,
      createdAt: l.createdAt.toISOString(),
    })),
  });
});

webhooksRouter.post(
  "/:id/test",
  webhookTestLimiter,
  requireVerifiedEmail,
  async (req, res) => {
    const user = currentUser(req);
    const id = z.string().uuid().parse(req.params.id);
    const endpoint = await prisma.webhookEndpoint.findFirst({ where: { id, userId: user.id } });
    if (!endpoint) {throw notFound();}
    if (!endpoint.enabled) {
      throw new AppError(400, "WEBHOOK_DISABLED", "Enable the endpoint before sending a test.");
    }

    // Only this endpoint gets the test. The row starts out claimed, so the worker can't send it too.
    const lease = newLease();
    const outbox = await prisma.$transaction(async (tx) => {
      const event = await tx.activityEvent.create({
        data: {
          userId: user.id,
          type: "progress.updated",
          payload: { source: "webhook.test", message: "Readshelf test delivery" },
        },
      });
      return tx.webhookOutbox.create({
        data: { eventId: event.id, endpointId: endpoint.id, attempts: 1, nextAttemptAt: lease },
      });
    });

    const result = await deliverClaimedRow(outbox.id, lease, { once: true });
    res.json({
      delivery: {
        outboxId: outbox.id,
        ok: result.ok,
        statusCode: result.statusCode,
        error: result.error,
      },
    });
  },
);
