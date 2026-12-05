import { randomBytes } from "node:crypto";
import type { ApiKeyScope } from "../generated/prisma/client.js";
import { prisma } from "../db.js";
import { AppError } from "../errors.js";
import { hashApiKey } from "./crypto-secret.js";
import {
  API_KEY_LAST_USED_MIN_INTERVAL_MS,
  API_KEY_PREFIX,
  MAX_API_KEYS,
} from "./m5-limits.js";

export type PublicApiKey = {
  id: string;
  name: string;
  prefix: string;
  lastFour: string;
  scope: ApiKeyScope;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  /** Only present right after create */
  key?: string;
};

export function serializeApiKey(
  row: {
    id: string;
    name: string;
    prefix: string;
    lastFour: string;
    scope: ApiKeyScope;
    expiresAt: Date | null;
    lastUsedAt: Date | null;
    revokedAt: Date | null;
    createdAt: Date;
  },
  rawKey?: string,
): PublicApiKey {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    lastFour: row.lastFour,
    scope: row.scope,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    ...(rawKey ? { key: rawKey } : {}),
  };
}

/** `rs_` + 32 random bytes as base64url (~45 chars) — D098. */
export function generateApiKeyMaterial(): { raw: string; hash: string; lastFour: string } {
  const raw = `${API_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return {
    raw,
    hash: hashApiKey(raw),
    lastFour: raw.slice(-4),
  };
}

export async function createApiKey(args: {
  userId: string;
  name: string;
  scope: ApiKeyScope;
  expiresAt: Date | null;
}): Promise<PublicApiKey> {
  const active = await prisma.apiKey.count({
    where: { userId: args.userId, revokedAt: null },
  });
  if (active >= MAX_API_KEYS) {
    throw new AppError(
      400,
      "API_KEY_LIMIT",
      `You can have at most ${MAX_API_KEYS} API keys. Revoke one first.`,
    );
  }

  const material = generateApiKeyMaterial();
  const row = await prisma.apiKey.create({
    data: {
      userId: args.userId,
      name: args.name.trim().slice(0, 80),
      keyHash: material.hash,
      prefix: API_KEY_PREFIX,
      lastFour: material.lastFour,
      scope: args.scope,
      expiresAt: args.expiresAt,
    },
  });
  return serializeApiKey(row, material.raw);
}

export async function listApiKeys(userId: string): Promise<PublicApiKey[]> {
  const rows = await prisma.apiKey.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => serializeApiKey(r));
}

export async function revokeApiKey(userId: string, id: string): Promise<PublicApiKey> {
  const existing = await prisma.apiKey.findFirst({ where: { id, userId } });
  if (!existing) throw new AppError(404, "API_KEY_NOT_FOUND", "That API key isn't in your account.");
  if (existing.revokedAt) return serializeApiKey(existing);
  const row = await prisma.apiKey.update({
    where: { id },
    data: { revokedAt: new Date() },
  });
  return serializeApiKey(row);
}

/** Touch lastUsedAt at most hourly (D098). */
export async function touchApiKeyLastUsed(id: string, lastUsedAt: Date | null): Promise<void> {
  const now = Date.now();
  if (lastUsedAt && now - lastUsedAt.getTime() < API_KEY_LAST_USED_MIN_INTERVAL_MS) return;
  await prisma.apiKey.update({
    where: { id },
    data: { lastUsedAt: new Date(now) },
  });
}
