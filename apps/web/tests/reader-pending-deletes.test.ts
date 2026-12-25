import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/api", () => ({ api: vi.fn(async () => undefined) }));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));
import { toast } from "sonner";
import { api } from "@/lib/api";
import { pendingDeletes, UNDO_MS } from "@/components/reader/reader-pending-deletes";

const request = vi.mocked(api);
const item = { bookId: "b", kind: "highlights", id: "h1" } as const;

beforeEach(() => {
  vi.useFakeTimers();
  request.mockClear();
});
afterEach(() => vi.useRealTimers());

it("undo brings the item back without asking the server", async () => {
  pendingDeletes.add(item);
  expect(pendingDeletes.getHidden().has("h1")).toBe(true);
  pendingDeletes.undo("h1");
  await vi.advanceTimersByTimeAsync(UNDO_MS * 2);
  expect(pendingDeletes.getHidden().has("h1")).toBe(false);
  expect(request).not.toHaveBeenCalled();
});

it("deletes once after the undo time, or at once when leaving", async () => {
  const onDeleted = vi.fn();
  pendingDeletes.onDeleted = onDeleted;
  pendingDeletes.add(item);
  await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
  expect(request).toHaveBeenCalledTimes(1);
  pendingDeletes.add({ ...item, id: "h2" });
  pendingDeletes.flush();
  await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request.mock.calls[1][1]).toMatchObject({ method: "DELETE", keepalive: true });
  expect(onDeleted).toHaveBeenCalledTimes(2);
});

it("shows the item again when the delete fails", async () => {
  request.mockRejectedValueOnce(new Error("offline"));
  pendingDeletes.add(item);
  await vi.advanceTimersByTimeAsync(UNDO_MS + 10);
  expect(pendingDeletes.getHidden().size).toBe(0);
  expect(toast.error).toHaveBeenCalledWith("offline");
});
