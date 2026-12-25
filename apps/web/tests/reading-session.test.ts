import { afterEach, beforeEach, expect, it, vi } from "vitest";
const harness = vi.hoisted(() => ({ cleanup: undefined as (() => void) | undefined }));
vi.mock("react", () => ({
  useEffect: (effect: () => (() => void) | undefined) => {
    harness.cleanup = effect();
  },
}));
vi.mock("@/lib/api", () => ({ api: vi.fn() }));
import { api } from "@/lib/api";
import { useReadingSession } from "@/hooks/use-reading-session";
const request = vi.mocked(api);
function visibility(value: string) {
  Object.defineProperty(document, "visibilityState", { configurable: true, value });
  document.dispatchEvent(new Event("visibilitychange"));
}
beforeEach(() => {
  vi.useFakeTimers();
  request.mockReset();
  visibility("visible");
});
afterEach(() => {
  harness.cleanup?.();
  vi.useRealTimers();
});
it("retries a failed start with the same key", async () => {
  request
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ session: { id: "s", checkpointSeq: 0 } });
  useReadingSession("book", true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[0][1]?.body).toEqual(request.mock.calls[1][1]?.body);
});
it("closes a late start after hide/show without replacing the new session", async () => {
  let resolveFirst!: (value: unknown) => void;
  request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
  );
  request.mockResolvedValue({ session: { id: "new", checkpointSeq: 0 } });
  useReadingSession("book", true);
  visibility("hidden");
  visibility("visible");
  await vi.advanceTimersByTimeAsync(0);
  resolveFirst({ session: { id: "old" } });
  await vi.advanceTimersByTimeAsync(0);
  expect(request.mock.calls[0][1]?.body).not.toEqual(request.mock.calls[1][1]?.body);
  expect(request.mock.calls.some(([url]) => url.endsWith("/old/end"))).toBe(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(request.mock.calls.some(([url]) => url.endsWith("/new/checkpoint"))).toBe(true);
});
it("starts a fresh session after hiding an adopted session", async () => {
  request.mockResolvedValue({ session: { id: "s", checkpointSeq: 0 } });
  useReadingSession("book", true);
  await vi.advanceTimersByTimeAsync(0);
  visibility("hidden");
  visibility("visible");
  await vi.advanceTimersByTimeAsync(0);
  const starts = request.mock.calls.filter(([url]) => url.endsWith("/sessions"));
  expect(starts).toHaveLength(2);
  expect(starts[0][1]?.body).not.toEqual(starts[1][1]?.body);
});
it("retries a missed check-in soon, with the same key, in the same session", async () => {
  request.mockResolvedValue({ session: { id: "s", checkpointSeq: 0, endedAt: null } });
  useReadingSession("book", true);
  await vi.advanceTimersByTimeAsync(0);
  request.mockRejectedValueOnce(new Error("offline"));
  await vi.advanceTimersByTimeAsync(60_000);
  await vi.advanceTimersByTimeAsync(10_000);
  const checkpoints = request.mock.calls.filter(([url]) => url.endsWith("/s/checkpoint"));
  expect(checkpoints).toHaveLength(2);
  expect(checkpoints[0][1]?.idempotencyKey).toBe(checkpoints[1][1]?.idempotencyKey);
  expect(checkpoints[0][1]?.body).toEqual(checkpoints[1][1]?.body);
  expect(request.mock.calls.filter(([url]) => url.endsWith("/sessions"))).toHaveLength(1);
});
