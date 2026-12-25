import { describe, expect, it } from "vitest";
import {
  WEBHOOK_DELIVERY_TIMEOUT_MS,
  WEBHOOK_LEASE_MS,
  WEBHOOK_MAX_ATTEMPTS,
  endpointCooldownMs,
  isWebhookEventType,
  webhookBackoffMs,
} from "../src/services/m5-limits.js";

const HOUR = 60 * 60 * 1000;

function totalWait(random: () => number): number {
  let total = 0;
  for (let attempt = 1; attempt < WEBHOOK_MAX_ATTEMPTS; attempt++) {total += webhookBackoffMs(attempt, random);}
  return total;
}

describe("m5 limits helpers", () => {
  it("knows event types", () => {
    expect(isWebhookEventType("highlight.created")).toBe(true);
    expect(isWebhookEventType("nope")).toBe(false);
  });

  it("spreads retries over about a day", () => {
    expect(totalWait(() => 0.5) / HOUR).toBeCloseTo(23.7, 1);
    expect(totalWait(() => 0) / HOUR).toBeGreaterThan(18);
    expect(totalWait(() => 1) / HOUR).toBeLessThan(29);
  });

  it("starts short, never shrinks, and adds 20% jitter either way", () => {
    expect(webhookBackoffMs(1, () => 0.5)).toBe(30_000);
    expect(webhookBackoffMs(1, () => 0)).toBe(24_000);
    expect(webhookBackoffMs(1, () => 1)).toBe(36_000);
    for (let n = 1; n < 20; n++) {
      expect(webhookBackoffMs(n + 1, () => 0.5)).toBeGreaterThanOrEqual(webhookBackoffMs(n, () => 0.5));
    }
  });

  it("caps the endpoint cooldown at 15 minutes", () => {
    expect(endpointCooldownMs(1)).toBe(30_000);
    expect(endpointCooldownMs(2)).toBe(60_000);
    expect(endpointCooldownMs(1000)).toBe(15 * 60_000);
  });

  it("leases a row for much longer than one attempt can take", () => {
    expect(WEBHOOK_LEASE_MS).toBeGreaterThan(WEBHOOK_DELIVERY_TIMEOUT_MS * 3);
  });
});
