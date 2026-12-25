import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

/**
 * Every error leaves the API in one shape (D037):
 *   { "error": { "code": "EMAIL_NOT_VERIFIED", "message": "Verify your email to upload." } }
 * `code` is stable for programs; `message` is for people.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "This endpoint does not exist."));
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  if (err instanceof ZodError) {
    const first = err.issues[0];
    const where = first?.path.length ? `${first.path.join(".")}: ` : "";
    res.status(400).json({
      error: { code: "VALIDATION_ERROR", message: `${where}${first?.message ?? "Invalid input."}` },
    });
    return;
  }

  // express.json() rejects bad JSON / oversized bodies with these
  if (typeof err === "object" && err !== null && "type" in err) {
    if (err.type === "entity.parse.failed") {
      res.status(400).json({ error: { code: "INVALID_JSON", message: "Request body is not valid JSON." } });
      return;
    }
    if (err.type === "entity.too.large") {
      res.status(413).json({ error: { code: "BODY_TOO_LARGE", message: "Request body is too large." } });
      return;
    }
  }

  // Anything Express or its parsers call a client mistake: bad URL encoding, charset, compression
  if (typeof err === "object" && err !== null && "status" in err) {
    const status = Number(err.status);
    if (status >= 400 && status < 500) {
      res.status(status).json({ error: { code: "BAD_REQUEST", message: "That request isn't valid." } });
      return;
    }
  }

  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong on our side." } });
};
