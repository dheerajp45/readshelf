import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlaceSaveQueue } from "@/components/reader/reader-save-queue";
import type { PlaceWrite } from "@/components/reader/reader-save-queue";
import { readUnsavedPlace, writeUnsavedPlace } from "@/components/reader/reader-unsaved-place";
import { PROGRESS_DEBOUNCE_MS } from "@/lib/progress";
import type { ProgressPayload } from "@/lib/progress";

const BOOK = "book";
const outage = () => Object.assign(new Error("Can't reach the server."), { status: 0 });

function progress(page: number, version = 1, extra: Partial<ProgressPayload> = {}): ProgressPayload {
  return {
    currentPosition: { page },
    furthestPosition: { page },
    percentComplete: page,
    updatedAt: new Date(version * 1000).toISOString(),
    syncVersion: version,
    lastDeviceId: "me",
    ...extra,
  };
}

/** A small server with the real forward-only rule for auto-saves. */
function setup(start: ProgressPayload | null = progress(1)) {
  const server = { row: start, version: start?.syncVersion ?? 0 };
  const writes: Array<PlaceWrite> = [];
  let inFlight = 0;
  let mostInFlight = 0;
  const send = vi.fn(async (write: PlaceWrite) => {
    inFlight += 1;
    mostInFlight = Math.max(mostInFlight, inFlight);
    writes.push(write);
    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    inFlight -= 1;
    const page = (write.position as { page: number }).page;
    const current = (server.row?.currentPosition as { page: number } | undefined)?.page ?? 0;
    const skippedCurrent = !write.intentional && page <= current;
    server.version += 1;
    server.row = progress(skippedCurrent ? current : page, server.version, {
      updatedAt: new Date(Date.now()).toISOString(),
    });
    return { progress: server.row, skippedCurrent };
  });
  const make = () =>
    new PlaceSaveQueue({
      bookId: BOOK,
      send,
      fetchServer: async () => server.row,
      selfDeviceId: () => "me",
    });
  return { server, writes, send, make, mostInFlight: () => mostInFlight };
}

const pages = (writes: Array<PlaceWrite>) =>
  writes.map((write) => (write.position as { page: number }).page);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("saving the reading place", () => {
  it("saves the waiting place when the reader closes inside the debounce", async () => {
    const { make, writes } = setup();
    const queue = make();
    queue.open(progress(1));
    const leave = queue.attach();
    queue.schedule({ page: 5 }, true);
    expect(writes).toEqual([]);
    leave();
    expect(pages(writes)).toEqual([5]);
    await vi.runAllTimersAsync();
    expect(readUnsavedPlace(BOOK)).toBeNull();
  });

  it.each([
    ["pagehide", () => window.dispatchEvent(new Event("pagehide"))],
    [
      "hidden",
      () => {
        Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
        document.dispatchEvent(new Event("visibilitychange"));
        Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
      },
    ],
  ])("saves the waiting place on %s", async (_name, leavePage) => {
    const { make, writes } = setup();
    const queue = make();
    queue.open(progress(1));
    const detach = queue.attach();
    queue.schedule({ page: 5 }, true);
    leavePage();
    expect(pages(writes)).toEqual([5]);
    await vi.advanceTimersByTimeAsync(200);
    detach();
  });

  it("sends one save at a time and the newest place wins", async () => {
    const { make, writes, mostInFlight } = setup();
    const queue = make();
    queue.open(progress(1));
    for (const page of [2, 3, 4]) {
      queue.schedule({ page }, true);
      void queue.flush();
    }
    await vi.runAllTimersAsync();
    expect(pages(writes)).toEqual([2, 4]);
    expect(mostInFlight()).toBe(1);
    expect(queue.getState().status).toBe("saved");
  });

  it("keeps an explicit save when reading goes on before it is sent", async () => {
    const { make, writes, server } = setup(progress(10));
    const queue = make();
    queue.open(progress(10));
    queue.schedule({ page: 11 }, true);
    void queue.flush();
    const saved = queue.saveNow({ page: 5 });
    queue.schedule({ page: 6 }, true);
    void queue.flush();
    await vi.runAllTimersAsync();
    expect((await saved)?.currentPosition).toEqual({ page: 5 });
    expect(pages(writes)).toEqual([11, 5, 6]);
    expect(server.row?.currentPosition).toEqual({ page: 6 });
  });

  it("doesn't rewrite a place the server already has", async () => {
    const { make, writes } = setup();
    const queue = make();
    queue.open(progress(1));
    queue.schedule({ page: 1 }, true);
    await vi.advanceTimersByTimeAsync(PROGRESS_DEBOUNCE_MS * 2);
    expect(writes).toEqual([]);
    expect(queue.getState().status).toBe("idle");
  });

  it("keeps a failed place, resends it when back online and then forgets it", async () => {
    const { make, send, server } = setup();
    const queue = make();
    queue.open(progress(1));
    const detach = queue.attach();
    send.mockRejectedValueOnce(outage());
    queue.schedule({ page: 7 }, true);
    expect(await queue.flush()).toBe(false);
    expect(queue.getState().status).toBe("error");
    expect(readUnsavedPlace(BOOK)?.position).toEqual({ page: 7 });
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(200);
    expect(server.row?.currentPosition).toEqual({ page: 7 });
    expect(readUnsavedPlace(BOOK)).toBeNull();
    detach();
  });

  it("retries by itself after an outage but not when signed out", async () => {
    const { make, send } = setup();
    const queue = make();
    queue.open(progress(1));
    const detach = queue.attach();
    send.mockRejectedValueOnce(outage());
    queue.schedule({ page: 2 }, true);
    await queue.flush();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(send).toHaveBeenCalledTimes(2);

    send.mockRejectedValueOnce(Object.assign(new Error("Signed out"), { status: 401 }));
    queue.schedule({ page: 3 }, true);
    await queue.flush();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(send).toHaveBeenCalledTimes(3);
    expect(readUnsavedPlace(BOOK)?.position).toEqual({ page: 3 });
    detach();
  });

  it("doesn't overwrite another device's newer place when resending", async () => {
    const { make, send, server } = setup();
    const queue = make();
    const moved = vi.fn();
    queue.listenForMoves(moved);
    queue.open(progress(1));
    send.mockRejectedValueOnce(outage());
    await queue.saveNow({ page: 4 }).catch(() => {});
    server.row = progress(30, 9, {
      lastDeviceId: "phone",
      updatedAt: new Date(Date.now() + 60_000).toISOString(),
    });
    await queue.flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(moved).toHaveBeenCalledWith(server.row);
    expect(readUnsavedPlace(BOOK)).toBeNull();
  });

  it("reports the other device's place when an auto-save is turned down", async () => {
    const { make, server } = setup();
    const queue = make();
    const moved = vi.fn();
    queue.listenForMoves(moved);
    queue.open(progress(1));
    server.row = progress(40, 5, { lastDeviceId: "phone" });
    queue.schedule({ page: 2 }, true);
    await vi.advanceTimersByTimeAsync(PROGRESS_DEBOUNCE_MS + 200);
    expect(moved).toHaveBeenCalledTimes(1);
    queue.schedule({ page: 3 }, true);
    await vi.advanceTimersByTimeAsync(PROGRESS_DEBOUNCE_MS + 200);
    expect(moved).toHaveBeenCalledTimes(1);
  });

  it("doesn't call another tab of this browser another device", async () => {
    const { make } = setup();
    const [first, second] = [make(), make()];
    const moved = vi.fn();
    second.listenForMoves(moved);
    first.open(progress(1));
    second.open(progress(1));
    first.schedule({ page: 9 }, true);
    void first.flush();
    await vi.advanceTimersByTimeAsync(200);
    second.schedule({ page: 3 }, true);
    void second.flush();
    await vi.advanceTimersByTimeAsync(200);
    expect(moved).not.toHaveBeenCalled();
  });
});

describe("opening with a place that wasn't saved", () => {
  const unsaved = {
    id: "u",
    position: { page: 8 },
    intentional: false,
    raiseFurthest: true,
    preserveFurthest: false,
    base: "1",
    savedAt: 500_000,
  };

  it("starts there and sends it", async () => {
    const { make, writes } = setup();
    writeUnsavedPlace(BOOK, unsaved);
    const queue = make();
    expect(queue.open(progress(1))).toEqual({ page: 8 });
    await vi.runAllTimersAsync();
    expect(pages(writes)).toEqual([8]);
    expect(readUnsavedPlace(BOOK)).toBeNull();
  });

  it("gives way to a newer place from another device", async () => {
    const { make, writes } = setup();
    writeUnsavedPlace(BOOK, unsaved);
    const newer = progress(3, 4, {
      lastDeviceId: "phone",
      updatedAt: new Date(600_000).toISOString(),
    });
    expect(make().open(newer)).toEqual({ page: 3 });
    await vi.runAllTimersAsync();
    expect(writes).toEqual([]);
    expect(readUnsavedPlace(BOOK)).toBeNull();
  });

  it("wins over an older place from another device", () => {
    const { make } = setup();
    writeUnsavedPlace(BOOK, unsaved);
    const older = progress(3, 4, {
      lastDeviceId: "phone",
      updatedAt: new Date(400_000).toISOString(),
    });
    expect(make().open(older)).toEqual({ page: 8 });
  });
});
