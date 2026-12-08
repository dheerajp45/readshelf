import { describe, expect, it } from "vitest";
import { buildWebhookHeaders, signWebhookBody, verifyWebhookSignature } from "../src/services/webhook-sign.js";
import { WEBHOOK_SIGNATURE_HEADER, WEBHOOK_TIMESTAMP_HEADER } from "../src/services/m5-limits.js";

describe("webhook HMAC (D058 / P017)", () => {
  it("signs timestamp.body and verifies", () => {
    const secret = "test-secret";
    const body = JSON.stringify({ id: "1", type: "progress.updated" });
    const ts = "1700000000";
    const sig = signWebhookBody(secret, ts, body);
    expect(sig).toMatch(/^[a-f0-9]{64}$/);
    expect(
      verifyWebhookSignature({
        secret,
        timestamp: ts,
        body,
        signatureHeader: `sha256=${sig}`,
      }),
    ).toBe(true);
    expect(
      verifyWebhookSignature({
        secret,
        timestamp: ts,
        body,
        signatureHeader: `sha256=${"0".repeat(64)}`,
      }),
    ).toBe(false);
  });

  it("builds required headers", () => {
    const headers = buildWebhookHeaders({
      body: "{}",
      secret: "abc",
      deliveryId: "d1",
      eventId: "e1",
      nowSeconds: 1_700_000_000,
    });
    expect(headers.Authorization).toBe("Bearer abc");
    expect(headers[WEBHOOK_TIMESTAMP_HEADER]).toBe("1700000000");
    expect(headers[WEBHOOK_SIGNATURE_HEADER]).toMatch(/^sha256=[a-f0-9]{64}$/);
  });
});
