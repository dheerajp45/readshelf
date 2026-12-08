import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

/**
 * Load .env files without ever overriding real environment variables (hosts inject those in prod).
 * Order — the first file that defines a value wins:
 *   1. apps/api/.env          our own settings (BETTER_AUTH_SECRET, S3_BUCKET, …)
 *   2. <repo>/.env.local      written by `neon deploy` (DATABASE_URL, AWS_* …)
 *   3. <repo>/.env            same, when the repo already had a .env
 *
 * Neon names its variables differently from ours; we map them here so either set works (D099):
 *   DATABASE_URL_UNPOOLED → DIRECT_URL
 *   AWS_ENDPOINT_URL_S3   → S3_ENDPOINT
 *   AWS_REGION            → S3_REGION
 *   AWS_ACCESS_KEY_ID     → S3_ACCESS_KEY_ID
 *   AWS_SECRET_ACCESS_KEY → S3_SECRET_ACCESS_KEY
 */
/** apps/api — found by walking up to its package.json, so it works from src/ (tsx) and dist/src/ (build). */
function findApiRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    if (existsSync(resolve(dir, "package.json")) && existsSync(resolve(dir, "prisma"))) {return dir;}
    dir = resolve(dir, "..");
  }
  return process.cwd();
}

const apiRoot = findApiRoot();
const repoRoot = resolve(apiRoot, "..", "..");

const files = [resolve(apiRoot, ".env"), resolve(repoRoot, ".env.local"), resolve(repoRoot, ".env")].filter(
  (file) => existsSync(file),
);
if (files.length > 0) {config({ path: files, quiet: true });}

const aliases: Array<[ours: string, neon: string]> = [
  ["DIRECT_URL", "DATABASE_URL_UNPOOLED"],
  ["S3_ENDPOINT", "AWS_ENDPOINT_URL_S3"],
  ["S3_REGION", "AWS_REGION"],
  ["S3_ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID"],
  ["S3_SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY"],
];
for (const [ours, neon] of aliases) {
  if (!process.env[ours] && process.env[neon]) {process.env[ours] = process.env[neon];}
}
