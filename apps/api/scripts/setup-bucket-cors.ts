/**
 * One-time bucket setup: allow the web app to upload/download directly (D030, D085).
 * Browsers block cross-site requests unless the bucket says the web origin is allowed (CORS).
 *
 *   npm run storage:cors -w api
 *
 * Uses the S3_* (or Neon AWS_*) settings and WEB_ORIGIN from the env files. Safe to run again.
 */
import { GetBucketCorsCommand, PutBucketCorsCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../src/env.js";

if (!env.S3_ENDPOINT || !env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
  console.error("Storage isn't configured: set S3_BUCKET plus the S3_* / AWS_* credentials first.");
  process.exit(1);
}

const client = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT,
  forcePathStyle: env.S3_FORCE_PATH_STYLE,
  credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

const origins = [...new Set([env.WEB_ORIGIN, "http://localhost:3000"])];

await client.send(
  new PutBucketCorsCommand({
    Bucket: env.S3_BUCKET,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: origins,
          AllowedMethods: ["PUT", "GET", "HEAD"],
          AllowedHeaders: ["*"],
          ExposeHeaders: ["ETag", "Content-Length"],
          MaxAgeSeconds: 3600,
        },
      ],
    },
  }),
);

const current = await client.send(new GetBucketCorsCommand({ Bucket: env.S3_BUCKET }));
console.log(`CORS set on bucket "${env.S3_BUCKET}" for: ${origins.join(", ")}`);
console.log(JSON.stringify(current.CORSRules, null, 2));
