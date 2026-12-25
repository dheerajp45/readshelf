import type { RequestHandler } from "express";
import { env } from "../env.js";
import { AppError } from "../errors.js";
import { logSecurity } from "../services/security-log.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Changes may only come from our own pages (second line of defence behind SameSite cookies). */
export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  const origin = req.get("origin");
  if ((origin && origin !== env.WEB_ORIGIN) || req.get("sec-fetch-site") === "cross-site") {
    logSecurity("origin_rejected", req);
    next(new AppError(403, "INVALID_ORIGIN", "This request didn't come from Readshelf."));
    return;
  }
  next();
};

function hasNullCharacter(value: unknown): boolean {
  if (typeof value === "string") {
    return value.includes("\u0000");
  }
  if (Array.isArray(value)) {
    return value.some(hasNullCharacter);
  }
  if (value && typeof value === "object" && !Buffer.isBuffer(value)) {
    return Object.entries(value).some(([key, item]) => key.includes("\u0000") || hasNullCharacter(item));
  }
  return false;
}

/** Postgres can't store U+0000, so refuse it with a clear answer instead of failing on the write. */
export const rejectNullCharacters: RequestHandler = (req, _res, next) => {
  if (hasNullCharacter(req.body)) {
    next(new AppError(400, "VALIDATION_ERROR", "Text can't contain null characters."));
    return;
  }
  next();
};
