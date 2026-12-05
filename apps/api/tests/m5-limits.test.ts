import { describe, expect, it } from "vitest";
import { isWebhookEventType, webhookBackoffMs } from "../src/services/m5-limits.js";

describe("m5 limits helpers", () => {
  it("knows event types", () => {
    expect(isWebhookEventType("highlight.created")).toBe(true);
    expect(isWebhookEventType("nope")).toBe(false);
  });

  it("grows backoff then caps", () => {
    expect(webhookBackoffMs(1)).toBe(2000);
    expect(webhookBackoffMs(20)).toBe(60 * 60 * 1000);
  });
});
