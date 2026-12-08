import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.WEBHOOK_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
  process.env.NODE_ENV = process.env.NODE_ENV === "production" ? "development" : process.env.NODE_ENV;
});

describe("crypto-secret (D081)", () => {
  it("round-trips AES-GCM secrets", async () => {
    const { decryptSecret, encryptSecret } = await import("../src/services/crypto-secret.js");
    const plain = "super-secret-value";
    const enc = encryptSecret(plain);
    expect(enc.split(".")).toHaveLength(3);
    expect(decryptSecret(enc)).toBe(plain);
  });
});
