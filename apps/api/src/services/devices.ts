import { prisma } from "../db.js";
import { AppError } from "../errors.js";

const LABEL_MAX = 60;

export function defaultDeviceLabel(userAgent: string | undefined): string {
  const ua = (userAgent ?? "").toLowerCase();
  if (ua.includes("iphone") || ua.includes("ipad")) {return "iPhone / iPad";}
  if (ua.includes("android")) {return "Android";}
  if (ua.includes("edg/")) {return "Edge";}
  if (ua.includes("firefox")) {return "Firefox";}
  if (ua.includes("chrome") || ua.includes("chromium")) {return "Chrome";}
  if (ua.includes("safari")) {return "Safari";}
  return "This browser";
}

export function clampDeviceLabel(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? "").trim().slice(0, LABEL_MAX);
  return trimmed || fallback;
}

/**
 * Register or refresh a device (D048). Client may send an existing id from localStorage.
 * Revoked ids are rejected so the client must create a new row.
 */
export async function registerDevice(args: {
  userId: string;
  deviceId?: string | null;
  label?: string | null;
  userAgent?: string;
}) {
  const fallback = defaultDeviceLabel(args.userAgent);
  const label = clampDeviceLabel(args.label ?? undefined, fallback);

  if (args.deviceId) {
    const existing = await prisma.device.findFirst({
      where: { id: args.deviceId, userId: args.userId },
    });
    if (existing?.revokedAt) {
      throw new AppError(403, "DEVICE_REVOKED", "This device was revoked. Register again.");
    }
    if (existing) {
      return prisma.device.update({
        where: { id: existing.id },
        data: { lastSeenAt: new Date(), label },
        select: deviceSelect,
      });
    }
  }

  return prisma.device.create({
    data: {
      userId: args.userId,
      label,
    },
    select: deviceSelect,
  });
}

export const deviceSelect = {
  id: true,
  label: true,
  lastSeenAt: true,
  createdAt: true,
  revokedAt: true,
} as const;

/** Touch lastSeen when a known active device makes a write. Returns null if unknown/revoked. */
export async function touchDevice(userId: string, deviceId: string | null | undefined) {
  if (!deviceId) {return null;}
  const row = await prisma.device.findFirst({
    where: { id: deviceId, userId, revokedAt: null },
    select: { id: true },
  });
  if (!row) {return null;}
  await prisma.device.update({
    where: { id: row.id },
    data: { lastSeenAt: new Date() },
  });
  return row.id;
}
