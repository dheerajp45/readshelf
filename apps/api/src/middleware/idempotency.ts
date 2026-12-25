import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors.js";
import { currentUser } from "./session.js";
import {
  claimIdempotency,
  fingerprintRequest,
  requireIdempotencyKey,
  settleIdempotency,
} from "../services/idempotency.js";

/**
 * Require Idempotency-Key on mutating routes (D045, D087).
 * On replay: return the stored status+body. On conflict: 409 IDEMPOTENCY_KEY_REUSED.
 */
export async function withIdempotency(req: Request, res: Response, next: NextFunction) {
  try {
    const user = currentUser(req);
    const key = requireIdempotencyKey(req.headers["idempotency-key"]);
    const fingerprint = fingerprintRequest(req.method, req.originalUrl, req.body ?? null);
    const hit = await claimIdempotency(user.id, key, fingerprint);

    if (hit.kind === "conflict") {
      throw new AppError(
        409,
        "IDEMPOTENCY_KEY_REUSED",
        "This Idempotency-Key was already used for a different request.",
      );
    }
    if (hit.kind === "replay") {
      res.status(hit.status).json(hit.body);
      return;
    }

    if (hit.kind === "in_progress") {
      throw new AppError(
        409,
        "IDEMPOTENCY_IN_PROGRESS",
        "This request is still being saved. Try again in a moment.",
      );
    }

    (req as Request & { idempotencyKey?: string }).idempotencyKey = key;

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      // Store the answer first: a retry that arrives right after it must find it
      void settleIdempotency(hit.id, res.statusCode || 200, (body ?? {}) as never)
        .catch((error: unknown) => console.error("[idempotency] save failed", error))
        .finally(() => originalJson(body));
      return res;
    }) as typeof res.json;

    next();
  } catch (error) {
    next(error);
  }
}

export function idempotencyKeyOf(req: Request): string | null {
  return (req as Request & { idempotencyKey?: string }).idempotencyKey ?? null;
}
