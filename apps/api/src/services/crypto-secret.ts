import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;
const TAG_LEN = 16;

/**
 * 32-byte key for AES-256-GCM (D081).
 * Prefer WEBHOOK_ENCRYPTION_KEY (base64); else derive from BETTER_AUTH_SECRET outside production.
 * Reads process.env directly so unit tests don't need the full env module.
 */
export function webhookEncryptionKey(): Buffer {
  const fromEnv = process.env.WEBHOOK_ENCRYPTION_KEY;
  if (fromEnv) {
    const buf = Buffer.from(fromEnv, "base64");
    if (buf.length !== 32) {
      throw new Error("WEBHOOK_ENCRYPTION_KEY must be 32 bytes, base64-encoded.");
    }
    return buf;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("WEBHOOK_ENCRYPTION_KEY is required in production.");
  }
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("Set WEBHOOK_ENCRYPTION_KEY or BETTER_AUTH_SECRET for webhook secret encryption.");
  }
  return createHash("sha256").update(`readshelf-webhook:${secret}`).digest();
}

/** Encrypt plaintext → `iv.tag.ciphertext` (all base64url). */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, webhookEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((b) => b.toString("base64url")).join(".");
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted secret format.");
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64!, "base64url");
  const tag = Buffer.from(tagB64!, "base64url");
  const data = Buffer.from(dataB64!, "base64url");
  if (iv.length !== IV_LEN || tag.length !== TAG_LEN) throw new Error("Invalid encrypted secret parts.");
  const decipher = createDecipheriv(ALGO, webhookEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/** Generate a high-entropy webhook shared secret (shown once). */
export function generateWebhookSecret(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex of an API key (D098). */
export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey, "utf8").digest("hex");
}
