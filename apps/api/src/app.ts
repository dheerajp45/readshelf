import express from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth, CLIENT_IP_HEADER } from "./auth.js";
import { env } from "./env.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { readDeviceHeader } from "./middleware/device.js";
import { accountRouter } from "./routes/account.js";
import { activityRouter } from "./routes/activity.js";
import { annotationsRouter, bookAnnotationsRouter } from "./routes/annotations.js";
import { booksRouter } from "./routes/books.js";
import { devicesRouter } from "./routes/devices.js";
import { meRouter } from "./routes/me.js";
import { bookSettingsRouter, settingsRouter } from "./routes/settings.js";
import { syncRouter } from "./routes/sync.js";
import { publicShowcaseRouter } from "./routes/public-showcase.js";
import { showcaseRouter } from "./routes/showcase.js";
import { webhooksRouter } from "./routes/webhooks.js";

/**
 * Express app (D036). Everything public lives under /api so the Next.js rewrite can forward it 1:1 (D080):
 *   /api/auth/*  → Better Auth
 *   /api/v1/*    → our REST API (versioned path; personal API keys deferred — see D098)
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
  app.use(readDeviceHeader);

  const health = (_req: express.Request, res: express.Response) => {
    res.json({ ok: true, service: "api", time: new Date().toISOString() });
  };
  app.get("/health", health);
  app.get("/api/v1/health", health);

  app.use("/api/v1/me", meRouter);
  app.use("/api/v1/account", accountRouter);
  app.use("/api/v1/activity", activityRouter);
  app.use("/api/v1/devices", devicesRouter);
  app.use("/api/v1/sync", syncRouter);
  app.use("/api/v1/settings", settingsRouter);
  // Showcase — session settings + public profile (D095); catalog deferred
  app.use("/api/v1/showcase", showcaseRouter);
  app.use("/api/v1/public/showcase", publicShowcaseRouter);
  // Webhooks — signed-in session (personal API keys deferred post-V1, D098)
  app.use("/api/v1/webhooks", webhooksRouter);
  // Nested annotation lists + per-book settings: /api/v1/books/:bookId/...
  app.use("/api/v1/books/:bookId", bookAnnotationsRouter);
  app.use("/api/v1/books/:bookId", bookSettingsRouter);
  app.use("/api/v1/books", booksRouter);
  // Item routes: /api/v1/highlights/:id, /bookmarks/:id, /notes/:id
  app.use("/api/v1", annotationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
