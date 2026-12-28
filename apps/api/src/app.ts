import express from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth.js";
import { env } from "./env.js";
import { errorHandler, notFoundHandler } from "./errors.js";
import { readDeviceHeader } from "./middleware/device.js";
import { apiLimiter } from "./middleware/rate-limit.js";
import { rejectNullCharacters, requireSameOrigin } from "./middleware/request-guards.js";
import { accountRouter } from "./routes/account.js";
import { activityRouter } from "./routes/activity.js";
import { annotationsRouter, bookAnnotationsRouter } from "./routes/annotations.js";
import { booksRouter } from "./routes/books/index.js";
import { devicesRouter } from "./routes/devices.js";
import { highlightsRouter } from "./routes/highlights.js";
import { exportRouter } from "./routes/export.js";
import { meRouter } from "./routes/me.js";
import { readingGoalRouter } from "./routes/reading-goal.js";
import { bookSettingsRouter, settingsRouter } from "./routes/settings.js";
import { syncRouter } from "./routes/sync.js";
import { publicShowcaseRouter } from "./routes/public-showcase.js";
import { showcaseRouter } from "./routes/showcase.js";
import { webhooksRouter } from "./routes/webhooks.js";
import { trustedProxy } from "./services/client-ip.js";
import { logAuthFailures } from "./services/security-log.js";

/** Sign-in bodies are tiny; anything bigger is abuse. */
const AUTH_BODY_LIMIT = "32kb";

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

  const health = (_req: express.Request, res: express.Response) => {
    res.json({ ok: true, service: "api", time: new Date().toISOString() });
  };
  // The host's own health checks don't pass through the web app
  app.get("/health", health);

  // Everything below must come through the web app, with one trusted client IP (D064, D119)
  app.use(trustedProxy());

  // Better Auth has no body limit of its own, so read the body here first
  app.all(
    "/api/auth/{*splat}",
    logAuthFailures,
    express.text({ type: () => true, limit: AUTH_BODY_LIMIT }),
    toNodeHandler(auth),
  );

  app.get("/api/v1/health", health);
  app.use("/api/v1", apiLimiter, requireSameOrigin);
  app.use(express.json({ limit: "100kb" }));
  app.use(rejectNullCharacters);
  app.use(readDeviceHeader);

  app.use("/api/v1/me", meRouter);
  app.use("/api/v1/account", accountRouter);
  app.use("/api/v1/activity/goal", readingGoalRouter);
  app.use("/api/v1/activity", activityRouter);
  app.use("/api/v1/devices", devicesRouter);
  app.use("/api/v1/sync", syncRouter);
  app.use("/api/v1/settings", settingsRouter);
  // Showcase — session settings + public profile (D095); catalog deferred
  app.use("/api/v1/showcase", showcaseRouter);
  app.use("/api/v1/public/showcase", publicShowcaseRouter);
  // Webhooks — signed-in session (personal API keys deferred post-V1, D098)
  app.use("/api/v1/webhooks", webhooksRouter);
  // Daily review and all highlights: /review/today, /highlights, /highlights/:id/review (D123, D125)
  app.use("/api/v1", highlightsRouter);
  // Highlights and notes as a file: /api/v1/export and /api/v1/books/:bookId/export (D124)
  app.use("/api/v1", exportRouter);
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
