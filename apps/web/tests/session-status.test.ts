import { describe, expect, it } from "vitest";
import { outageKind, sessionRetryDelay, sessionStatus } from "@/lib/session-status";

const idle = { data: null, error: null, isPending: false };

describe("session status", () => {
  it("only calls a clear answer from the server signed out", () => {
    expect(sessionStatus(idle)).toBe("signed-out");
    expect(sessionStatus({ ...idle, error: { status: 401 } })).toBe("signed-out");
    for (const error of [{ status: 500 }, { status: 502 }, { status: 429 }, { status: 0 }, {}]) {
      expect(sessionStatus({ ...idle, error })).toBe("unreachable");
    }
  });

  it("stays signed in when a background check fails", () => {
    expect(sessionStatus({ data: { user: {} }, error: { status: 502 }, isPending: false })).toBe(
      "signed-in",
    );
  });

  it("waits for the first answer", () => {
    expect(sessionStatus({ ...idle, isPending: true })).toBe("loading");
  });

  it("tells a sleeping server from a lost connection", () => {
    expect(outageKind({ status: 502 })).toBe("waking");
    expect(outageKind({})).toBe("unreachable");
    expect(outageKind(null)).toBe("unreachable");
  });

  it("slows its retries down to every ten seconds", () => {
    expect(sessionRetryDelay(0)).toBe(2000);
    expect(sessionRetryDelay(50)).toBe(10_000);
  });
});
