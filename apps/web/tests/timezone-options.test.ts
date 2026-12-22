import { describe, expect, it } from "vitest";
import { FALLBACK_TIMEZONES, timezoneOptions } from "../src/lib/timezone-options";

describe("timezone options", () => {
  it("includes UTC, the detected timezone, and a saved timezone outside the fallback list", () => {
    const options = timezoneOptions({
      detected: "Asia/Kolkata",
      saved: "Pacific/Chatham",
      available: FALLBACK_TIMEZONES,
    });
    expect(options).toContain("UTC");
    expect(options).toContain("Asia/Kolkata");
    expect(options).toContain("Pacific/Chatham");
    expect(new Set(options).size).toBe(options.length);
  });

  it("keeps a chosen timezone that failed to save", () => {
    const options = timezoneOptions({
      detected: "UTC",
      saved: "Europe/London",
      chosen: "America/Argentina/Buenos_Aires",
      available: FALLBACK_TIMEZONES,
    });
    expect(options).toContain("America/Argentina/Buenos_Aires");
  });

  it("uses the full supported list when the runtime provides it", () => {
    const options = timezoneOptions({ detected: "UTC", saved: null });
    expect(options.length).toBeGreaterThan(FALLBACK_TIMEZONES.length);
  });
});
