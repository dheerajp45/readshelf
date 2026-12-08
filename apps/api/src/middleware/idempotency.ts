import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors.js";
import { currentUser } from "./session.js";
import {
  fingerprintRequest,
  lookupIdempotency,
  requireIdempotencyKey,
  saveIdempotency,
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
    const hit = await lookupIdempotency(user.id, key, fingerprint);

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

    (req as Request & { idempotencyKey?: string }).idempotencyKey = key;

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      const status = res.statusCode || 200;
      void saveIdempotency({
        userId: user.id,
        key,
        fingerprint,
        status,
        body: (body ?? null) as never,
      }).catch((error) => console.error("[idempotency] save failed", error));
      return originalJson(body);
    }) as typeof res.json;

    next();
  } catch (error) {
    next(error);
  }
}

export function idempotencyKeyOf(req: Request): string | null {
  return (req as Request & { idempotencyKey?: string }).idempotencyKey ?? null;
}
