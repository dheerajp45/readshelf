import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env.js";
import { AppError } from "./errors.js";

/**
 * S3-compatible object storage (D029). Works with Backblaze B2, Cloudflare R2, Supabase Storage, …
 * Book files are private objects: the browser only ever gets short-lived signed URLs (D011).
 */
const configured = Boolean(
  env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY,
);

const client = configured
  ? new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID!,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      },
      // Some S3-compatible vendors reject the newer default checksum headers on presigned PUTs.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    })
  : null;

export function isStorageConfigured(): boolean {
  return configured;
}

function requireClient(): S3Client {
  if (!client) {
    throw new AppError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "File storage is not set up yet. Add the S3_* settings to the API .env.",
    );
  }
  return client;
}

const bucket = () => env.S3_BUCKET!;

/** Signed PUT URL bound to the exact size and type, so the browser can't send something else (D088). */
export async function presignUpload(key: string, contentType: string, size: number, expiresInSeconds = 600) {
  const command = new PutObjectCommand({
    Bucket: bucket(),
    Key: key,
    ContentType: contentType,
    ContentLength: size,
  });
  return getSignedUrl(requireClient(), command, {
    expiresIn: expiresInSeconds,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
}

/** Short-lived signed GET for reading a book (D085: client downloads the whole file once). */
export async function presignDownload(key: string, expiresInSeconds = 600, signingDate?: Date) {
  const command = new GetObjectCommand({ Bucket: bucket(), Key: key });
  return getSignedUrl(requireClient(), command, {
    expiresIn: expiresInSeconds,
    ...(signingDate && { signingDate }),
  });
}

/** Copy inside the bucket; the file never passes through this server. */
export async function copyObject(from: string, to: string): Promise<void> {
  await requireClient().send(
    new CopyObjectCommand({
      Bucket: bucket(),
      Key: to,
      CopySource: `${bucket()}/${from.split("/").map(encodeURIComponent).join("/")}`,
    }),
  );
}

/** Returns the object's size in bytes, or null if it doesn't exist. */
export async function headObjectSize(key: string): Promise<number | null> {
  try {
    const result = await requireClient().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    return result.ContentLength ?? 0;
  } catch (error) {
    if (isNotFound(error)) {return null;}
    throw error;
  }
}

export async function getObjectBytes(key: string): Promise<Uint8Array> {
  const result = await requireClient().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
  if (!result.Body) {throw new Error(`Empty body for object ${key}`);}
  return result.Body.transformToByteArray();
}

/** Deleting a missing object is not an error in S3, so this is safe to retry. */
export async function deleteObject(key: string): Promise<void> {
  await requireClient().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
}

function isNotFound(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {return false;}
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return e.name === "NotFound" || e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404;
}

export async function putObject(
  key: string,
  bytes: Uint8Array,
  contentType: string,
  cacheControl?: string,
): Promise<void> {
  await requireClient().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: key,
      Body: bytes,
      ContentType: contentType,
      CacheControl: cacheControl,
    }),
  );
}

/** Every key under a prefix, page by page (S3 returns at most 1000 per call). */
export async function* listObjectKeys(prefix: string): AsyncGenerator<string> {
  let continuationToken: string | undefined;
  do {
    const page = await requireClient().send(
      new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: continuationToken }),
    );
    for (const object of page.Contents ?? []) {
      if (object.Key) {yield object.Key;}
    }
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
}
