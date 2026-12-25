import { describe, expect, it } from "vitest";
import { ApiError } from "../src/lib/api";
import { isSameCover, queryRetryDelay, shouldRetryQuery } from "../src/lib/queries";

describe("query retries (P8)", () => {
  it("retries lost connections and server errors twice, never a 4xx or a bug", () => {
    for (const status of [0, 500, 502, 503]) {
      const error = new ApiError(status, "X", "x");
      expect([0, 1, 2].map((count) => shouldRetryQuery(count, error))).toEqual([true, true, false]);
    }
    for (const status of [400, 401, 403, 404, 409, 429]) {
      expect(shouldRetryQuery(0, new ApiError(status, "X", "x"))).toBe(false);
    }
    expect(shouldRetryQuery(0, new TypeError("bug"))).toBe(false);
  });

  it("waits longer each time, up to a limit", () => {
    expect(queryRetryDelay(0)).toBeGreaterThanOrEqual(800);
    expect(queryRetryDelay(0)).toBeLessThanOrEqual(1200);
    expect(queryRetryDelay(1)).toBeGreaterThanOrEqual(1600);
    expect(queryRetryDelay(20)).toBeLessThanOrEqual(12_000);
  });
});

describe("cover links (P4)", () => {
  it("treats a renewed signature as the same picture, and another file as a new one", () => {
    expect(isSameCover("https://s/a.jpg?sig=1", "https://s/a.jpg?sig=2")).toBe(true);
    expect(isSameCover("https://s/a.jpg?sig=1", "https://s/b.jpg?sig=1")).toBe(false);
  });
});
