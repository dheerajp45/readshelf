import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ensureDeviceRegistered } from "@/lib/device";

/**
 * Regression: the app shell (devices query) and the reader sync poll both call
 * ensureDeviceRegistered on first load. When they raced, each POST created its own
 * Device row, so the sync banner blamed "another device" for the user's own page turns.
 */
describe("device registration", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shares one request across concurrent callers", async () => {
    let created = 0;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      created++;
      return {
        ok: true,
        status: body.id ? 200 : 201,
        json: async () => ({
          device: {
            id: "11111111-1111-4111-8111-111111111111",
            label: "Chrome",
            lastSeenAt: "2026-12-08T10:00:00Z",
            createdAt: "2026-12-08T10:00:00Z",
            revokedAt: null,
          },
        }),
      } as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    const [first, second] = await Promise.all([
      ensureDeviceRegistered(),
      ensureDeviceRegistered(),
    ]);

    expect(created).toBe(1);
    expect(first.id).toBe(second.id);
    expect(localStorage.getItem("readshelf.deviceId")).toBe(first.id);
  });

  it("registers again on a later call once the first settles", async () => {
    let created = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        created++;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            device: {
              id: "22222222-2222-4222-8222-222222222222",
              label: "Chrome",
              lastSeenAt: "2026-12-08T10:00:00Z",
              createdAt: "2026-12-08T10:00:00Z",
              revokedAt: null,
            },
          }),
        } as Response;
      }),
    );

    await ensureDeviceRegistered();
    await ensureDeviceRegistered();

    expect(created).toBe(2);
  });
});
