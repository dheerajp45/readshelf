import "./load-env.js";
import { z } from "zod";

/**
 * All configuration comes from environment variables (never from code or git).
 * Parsed once at startup so a missing/invalid value fails loudly instead of halfway through a request.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  // A bare origin (scheme + host + port): no path, no trailing slash. Browsers send the Origin
  // header in that form, and Better Auth compares it literally, so `https://app.example/` would
  // otherwise never match and every POST (Google sign-in, account deletion) would be rejected.
  WEB_ORIGIN: z
    .url()
    .default("http://localhost:3000")
    .transform((value) => new URL(value).origin),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required (Neon pooled connection string)"),

  BETTER_AUTH_SECRET: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),

  /** 32-byte key, base64 — encrypts webhook secrets at rest (D081). Required in production. */
  WEBHOOK_ENCRYPTION_KEY: z.string().optional(),

  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  JOBS_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

// Empty strings in .env mean "not set".
const raw = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== undefined && value !== ""),
);

const parsed = schema.safeParse(raw);
if (!parsed.success) {
  console.error("Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
