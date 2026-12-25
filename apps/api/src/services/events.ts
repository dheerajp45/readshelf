import type { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../db.js";
import { env } from "../env.js";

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

/** Append an activity event (D043) and fan out to matching webhook endpoints (D057). */
export async function recordEvent(
  args: {
    userId: string;
    bookId?: string | null;
    deviceId?: string | null;
    apiKeyId?: string | null;
    type: ActivityType;
    payload: Prisma.InputJsonValue;
    idempotencyKey?: string | null;
  },
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  const event = await tx.activityEvent.create({
    data: {
      userId: args.userId,
      bookId: args.bookId ?? null,
      deviceId: args.deviceId ?? null,
      apiKeyId: args.apiKeyId ?? null,
      type: args.type,
      payload: args.payload,
      idempotencyKey: args.idempotencyKey ?? null,
    },
  });

  if (!env.WEBHOOKS_ENABLED) {return event;}

  const endpoints = await tx.webhookEndpoint.findMany({
    where: {
      userId: args.userId,
      enabled: true,
      subscribedTypes: { has: args.type },
    },
    select: { id: true },
  });

  if (endpoints.length > 0) {
    await tx.webhookOutbox.createMany({
      data: endpoints.map((ep) => ({
        eventId: event.id,
        endpointId: ep.id,
      })),
    });
  }

  return event;
}
