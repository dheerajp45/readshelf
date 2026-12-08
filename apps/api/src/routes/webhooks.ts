import { Router } from "express";
import { z } from "zod";
import { AppError } from "../errors.js";
import { mutationLimiter, webhookTestLimiter } from "../middleware/rate-limit.js";
import { currentUser, requireSession, requireVerifiedEmail } from "../middleware/session.js";
import { prisma } from "../db.js";
import { encryptSecret, generateWebhookSecret } from "../services/crypto-secret.js";
import {
  ALL_WEBHOOK_EVENT_TYPES,
  MAX_WEBHOOK_ENDPOINTS,
  isWebhookEventType,
} from "../services/m5-limits.js";
import { assertHttpsWebhookUrl } from "../services/ssrf.js";
import { deliverOutboxRow } from "../services/webhook-deliver.js";
import { recordEvent } from "../services/events.js";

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
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(secretOnce ? { secret: secretOnce } : {}),
  };
}

webhooksRouter.get("/event-types", (_req, res) => {
  res.json({ types: ALL_WEBHOOK_EVENT_TYPES });
});

webhooksRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const rows = await prisma.webhookEndpoint.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
  });
  res.json({ endpoints: rows.map((r) => publicEndpoint(r)) });
});

webhooksRouter.post("/", mutationLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const body = createBody.parse(req.body);
  assertHttpsWebhookUrl(body.url);
  const subscribedTypes = normalizeTypes(body.subscribedTypes);

  const count = await prisma.webhookEndpoint.count({ where: { userId: user.id } });
  if (count >= MAX_WEBHOOK_ENDPOINTS) {
    throw new AppError(
      400,
      "WEBHOOK_LIMIT",
      `You can have at most ${MAX_WEBHOOK_ENDPOINTS} webhook endpoints.`,
    );
  }

  const secret = generateWebhookSecret();
  const row = await prisma.webhookEndpoint.create({
    data: {
      userId: user.id,
      url: body.url,
      secretEncrypted: encryptSecret(secret),
      subscribedTypes,
    },
  });
  res.status(201).json({ endpoint: publicEndpoint(row, secret) });
});

webhooksRouter.patch("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const body = patchBody.parse(req.body);
  const existing = await prisma.webhookEndpoint.findFirst({ where: { id, userId: user.id } });
  if (!existing) {throw new AppError(404, "WEBHOOK_NOT_FOUND", "That webhook isn't in your account.");}

  if (body.url) {assertHttpsWebhookUrl(body.url);}
  const subscribedTypes = body.subscribedTypes ? normalizeTypes(body.subscribedTypes) : undefined;

  const row = await prisma.webhookEndpoint.update({
    where: { id },
    data: {
      ...(body.url ? { url: body.url } : {}),
      ...(subscribedTypes ? { subscribedTypes } : {}),
      ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
    },
  });
  res.json({ endpoint: publicEndpoint(row) });
});

webhooksRouter.post("/:id/rotate-secret", mutationLimiter, requireVerifiedEmail, async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const existing = await prisma.webhookEndpoint.findFirst({ where: { id, userId: user.id } });
  if (!existing) {throw new AppError(404, "WEBHOOK_NOT_FOUND", "That webhook isn't in your account.");}

  const secret = generateWebhookSecret();
  const row = await prisma.webhookEndpoint.update({
    where: { id },
    data: {
      secondarySecretEncrypted: existing.secretEncrypted,
      secretEncrypted: encryptSecret(secret),
    },
  });
  res.json({ endpoint: publicEndpoint(row, secret) });
});

webhooksRouter.delete("/:id", mutationLimiter, async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const result = await prisma.webhookEndpoint.deleteMany({ where: { id, userId: user.id } });
  if (result.count === 0) {
    throw new AppError(404, "WEBHOOK_NOT_FOUND", "That webhook isn't in your account.");
  }
  res.status(204).end();
});

webhooksRouter.get("/:id/deliveries", async (req, res) => {
  const user = currentUser(req);
  const id = z.string().uuid().parse(req.params.id);
  const existing = await prisma.webhookEndpoint.findFirst({ where: { id, userId: user.id } });
  if (!existing) {throw new AppError(404, "WEBHOOK_NOT_FOUND", "That webhook isn't in your account.");}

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
    if (!endpoint) {throw new AppError(404, "WEBHOOK_NOT_FOUND", "That webhook isn't in your account.");}
    if (!endpoint.enabled) {
      throw new AppError(400, "WEBHOOK_DISABLED", "Enable the endpoint before sending a test.");
    }

    const event = await prisma.$transaction(async (tx) => {
      const ev = await recordEvent(
        {
          userId: user.id,
          type: "progress.updated",
          payload: { source: "webhook.test", message: "Readshelf test delivery" },
        },
        tx,
      );
      // Ensure this endpoint gets a row even if it isn't subscribed to progress.updated
      const existing = await tx.webhookOutbox.findFirst({
        where: { eventId: ev.id, endpointId: endpoint.id },
      });
      if (!existing) {
        await tx.webhookOutbox.create({
          data: { eventId: ev.id, endpointId: endpoint.id },
        });
      }
      return ev;
    });

    const outbox = await prisma.webhookOutbox.findFirst({
      where: { eventId: event.id, endpointId: endpoint.id },
    });
    if (!outbox) {throw new AppError(500, "WEBHOOK_OUTBOX_MISSING", "Couldn't queue the test delivery.");}

    const result = await deliverOutboxRow(outbox.id);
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
