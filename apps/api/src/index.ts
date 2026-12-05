import { createApp } from "./app.js";
import { prisma } from "./db.js";
import { env } from "./env.js";
import { startCleanupJob } from "./jobs/cleanup.js";
import { startWebhookWorker } from "./jobs/webhook-worker.js";
import { isStorageConfigured } from "./storage.js";

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`[api] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  console.log(`[api] web origin: ${env.WEB_ORIGIN}`);
  if (!isStorageConfigured()) {
    console.log("[api] storage not configured — uploads are off until S3_* is set (see .env.example)");
  }
});

const stopCleanup = env.JOBS_ENABLED ? startCleanupJob() : () => undefined;
const stopWebhooks = env.JOBS_ENABLED ? startWebhookWorker() : () => undefined;

// Graceful shutdown: finish in-flight requests, then close the DB pool
const shutdown = (signal: string) => {
  console.log(`[api] ${signal} received, shutting down`);
  stopCleanup();
  stopWebhooks();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
