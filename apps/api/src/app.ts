import express from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth, CLIENT_IP_HEADER } from "./auth.js";
import { env } from "./env.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { accountRouter } from "./routes/account.js";
import { annotationsRouter, bookAnnotationsRouter } from "./routes/annotations.js";
import { booksRouter } from "./routes/books.js";
import { meRouter } from "./routes/me.js";

/**
 * Express app (D036). Everything public lives under /api so the Next.js rewrite can forward it 1:1 (D080):
 *   /api/auth/*  → Better Auth
 *   /api/v1/*    → our REST API (D098: versioned)
 *   /health      → liveness for the host / uptime pings (D089)
 */
export function createApp() {
  const app = express();

  // Requests arrive through the Next.js proxy (+ the host's proxy in prod): trust X-Forwarded-For (D080)
  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "same-site" } }));

  // One trusted client IP for every rate limiter (D064): Express derives it from the socket +
  // TRUST_PROXY hops, then overwrites x-client-ip so a client can never supply its own.
  app.use((req, _res, next) => {
    req.headers[CLIENT_IP_HEADER] = req.ip ?? req.socket.remoteAddress ?? "";
    next();
  });

  // Better Auth reads the raw body itself — mount it BEFORE express.json()
  app.all("/api/auth/{*splat}", toNodeHandler(auth));

  app.use(express.json({ limit: "100kb" }));

  const health = (_req: express.Request, res: express.Response) => {
    res.json({ ok: true, service: "api", time: new Date().toISOString() });
  };
  app.get("/health", health);
  app.get("/api/v1/health", health);

  app.use("/api/v1/me", meRouter);
  app.use("/api/v1/account", accountRouter);
  // Nested annotation lists: /api/v1/books/:bookId/highlights|bookmarks|notes
  app.use("/api/v1/books/:bookId", bookAnnotationsRouter);
  app.use("/api/v1/books", booksRouter);
  // Item routes: /api/v1/highlights/:id, /bookmarks/:id, /notes/:id
  app.use("/api/v1", annotationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
