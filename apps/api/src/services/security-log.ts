/* eslint-disable no-console -- these lines are the security log */
import type { Request, RequestHandler } from "express";

/**
 * One JSON line per security event, for the host's log search (see docs/SECURITY.md, runbook).
 * Never logs emails, passwords, cookies or full addresses.
 */
export type SecurityEvent =
  | "auth_failed"
  | "proxy_rejected"
  | "origin_rejected"
  | "rate_limited"
  | "session_revoked";

/** Keep only the network part: enough to spot an attack, not enough to identify a reader. */
export function shortIp(ip: string): string {
  const v4 = ip.replace(/^::ffff:/i, "");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
    return v4.replace(/\.\d+$/, ".x");
  }
  return ip.includes(":") ? `${ip.split(":").slice(0, 3).join(":")}::x` : "unknown";
}

export function logSecurity(event: SecurityEvent, req: Request, extra: Record<string, unknown> = {}) {
  console.warn(
    JSON.stringify({
      security: event,
      at: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl.split("?")[0]?.slice(0, 120),
      ip: shortIp(req.get("x-client-ip") || req.ip || ""),
      ...(req.auth ? { userId: req.auth.user.id } : {}),
      ...extra,
    }),
  );
}

/** Failed sign-ins and blocked auth calls show up as 4xx answers from Better Auth. */
export const logAuthFailures: RequestHandler = (req, res, next) => {
  res.on("finish", () => {
    if (res.statusCode === 429) {
      logSecurity("rate_limited", req);
    } else if (res.statusCode >= 400 && res.statusCode < 500) {
      logSecurity("auth_failed", req, { status: res.statusCode });
    }
  });
  next();
};
