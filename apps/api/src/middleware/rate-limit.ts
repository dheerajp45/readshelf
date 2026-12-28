import type { Request } from "express";
import { clientIp } from "../services/client-ip.js";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";

/**
 * Rate limits for our own routes (D064, D090). Login/signup limits live in Better Auth (auth.ts).
 * Keyed by user id when signed in (fair per account), otherwise by client IP.
 * Exact numbers are still P018 — these are safe starting values.
 */
function keyByUserOrIp(req: Request): string {
  return req.auth?.user.id ?? ipKeyGenerator(clientIp(req));
}

const message = (text: string) => ({ error: { code: "RATE_LIMITED", message: text } });

/** Everything under /api/v1, per address, before any database work. Far above normal reading. */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 1200,
  standardHeaders: false,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(clientIp(req)),
  message: message("Too many requests. Wait a minute and try again."),
});

/** Presign + finalize: generous enough for a batch of uploads, blocks scripted floods. */
export const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: keyByUserOrIp,
  message: message("Too many uploads at once. Wait a few minutes and try again."),
});

/** Other writes (rename, delete). */
export const mutationLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: keyByUserOrIp,
  message: message("Too many changes in a short time. Slow down a little."),
});

/** Highlight exports read many rows at once (D124). */
export const exportLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: keyByUserOrIp,
  message: message("Too many downloads in a short time. Wait a minute and try again."),
});

/** Password re-entry for account deletion is rate limited like login (D094). */
export const sensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: keyByUserOrIp,
  message: message("Too many attempts. Try again in 15 minutes."),
});

/** Webhook test sends (D066, D090). */
export const webhookTestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: keyByUserOrIp,
  message: message("Too many webhook tests. Wait a few minutes."),
});
