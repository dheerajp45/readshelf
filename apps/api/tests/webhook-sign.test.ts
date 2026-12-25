import { describe, expect, it } from "vitest";
import { buildWebhookHeaders, signWebhookBody, verifyWebhookSignature } from "../src/services/webhook-sign.js";
import {
  WEBHOOK_PREVIOUS_SIGNATURE_HEADER,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_TIMESTAMP_HEADER,
} from "../src/services/m5-limits.js";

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

  it("adds the old secret's signature in its own header during a rotation", () => {
    const args = { body: "{}", secret: "new", deliveryId: "d1", eventId: "e1", nowSeconds: 1_700_000_000 };
    const plain = buildWebhookHeaders(args);
    expect(plain).not.toHaveProperty(WEBHOOK_PREVIOUS_SIGNATURE_HEADER);

    const rotated = buildWebhookHeaders({ ...args, previousSecret: "old" });
    const { [WEBHOOK_PREVIOUS_SIGNATURE_HEADER]: previous, ...rest } = rotated;
    expect(rest).toEqual(plain); // existing receivers see no difference
    const check = (secret: string, signatureHeader: string) =>
      verifyWebhookSignature({ secret, timestamp: "1700000000", body: "{}", signatureHeader });
    expect(check("old", previous!)).toBe(true);
    expect(check("new", rotated[WEBHOOK_SIGNATURE_HEADER]!)).toBe(true);
    expect(check("old", rotated[WEBHOOK_SIGNATURE_HEADER]!)).toBe(false);
  });
});
