import { describe, expect, it } from "vitest";
import { formatElapsed, parseOfflineTimer, timerMinutes } from "../src/lib/offline-reading";

describe("offline timer (D114)", () => {
  it("reads only a valid stored timer", () => {
    expect(parseOfflineTimer('{"bookId":"b1","startedAt":5}')).toEqual({ bookId: "b1", startedAt: 5 });
    for (const raw of [null, "", "nope", "null", "{}", '{"bookId":"b1","startedAt":"5"}']) {
      expect(parseOfflineTimer(raw)).toBeNull();
    }
  });

  it("rounds to whole minutes between 1 and a day, even if the clock moved back", () => {
    expect(timerMinutes(0, 10_000)).toBe(1);
    expect(timerMinutes(0, 32 * 60_000 + 20_000)).toBe(32);
    expect(timerMinutes(60_000, 0)).toBe(1);
    expect(timerMinutes(0, 3 * 24 * 60 * 60_000)).toBe(1440);
  });

  it("formats elapsed time", () => {
    expect(formatElapsed(245_000)).toBe("4:05");
    expect(formatElapsed(3_729_000)).toBe("1:02:09");
    expect(formatElapsed(-5)).toBe("0:00");
  });
});
