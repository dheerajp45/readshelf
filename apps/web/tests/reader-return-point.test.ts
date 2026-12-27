import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReaderPlaceStore } from "@/components/reader/reader-place-store";
import { isBigJump, ReturnPoint } from "@/components/reader/reader-return-point";
import type { ReturnView } from "@/components/reader/reader-return-point";
import { PlaceSaveQueue } from "@/components/reader/reader-save-queue";
import type { PlaceWrite } from "@/components/reader/reader-save-queue";
import { readUnsavedPlace } from "@/components/reader/reader-unsaved-place";
import { isPdfPosition, PROGRESS_DEBOUNCE_MS } from "@/lib/progress";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";

const BOOK = "book";
const view = (change: Partial<ReturnView> = {}): ReturnView => ({
  reading: true,
  outline: [],
  pageLayout: "single",
  paged: true,
  ...change,
});
const chapter = (page: number, depth = 0) => ({ id: `c${page}-${depth}`, label: "", depth, page });
const epub = (spineIndex: number, charOffset: number) => ({ spineIndex, charOffset });
const row = (position: ProgressPosition): ProgressPayload => ({
  currentPosition: position,
  furthestPosition: position,
  percentComplete: 0,
  updatedAt: new Date(0).toISOString(),
  syncVersion: 1,
});

/** The real queue and place store, wired the way reader-workspace.tsx does it. */
function setup(start: ProgressPosition, change: Partial<ReturnView> = {}) {
  const writes: Array<PlaceWrite> = [];
  const queue = new PlaceSaveQueue({
    bookId: BOOK,
    send: async (write) => {
      writes.push(write);
      return { progress: row(write.position) };
    },
    fetchServer: async () => null,
    selfDeviceId: () => "me",
  });
  const place = new ReaderPlaceStore();
  place.set({ position: queue.open(row(start)), furthest: start, chapterLabel: "One" });
  const point = new ReturnPoint({ queue, place });
  point.setView(view(change));
  const report = (position: ProgressPosition) => {
    const counts = point.arrive(position);
    place.moveTo(position, counts);
    queue.schedule(position, true);
  };
  const jump = (position: ProgressPosition) => {
    if (isPdfPosition(position)) {
      point.leaveFor(position);
      report(position);
    } else {
      point.startJump();
      report(position);
      point.endJump();
    }
  };
  const settle = () => vi.advanceTimersByTimeAsync(PROGRESS_DEBOUNCE_MS + 100);
  return { writes, queue, place, point, report, jump, settle };
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("what counts as a big jump", () => {
  it.each([
    [{ page: 10 }, { page: 12 }, {}, false],
    [{ page: 10 }, { page: 13 }, {}, true],
    [{ page: 10 }, { page: 7 }, {}, true],
    // Two spreads side by side are one turn apart, whichever page was current.
    [{ page: 4 }, { page: 1 }, { pageLayout: "double" as const }, false],
    [{ page: 4 }, { page: 7 }, { pageLayout: "double" as const }, true],
    [{ page: 10 }, { page: 11 }, { outline: [chapter(1), chapter(11)] }, true],
    [{ page: 10 }, { page: 11 }, { outline: [chapter(1), chapter(11, 1)] }, false],
    [epub(0, 0), epub(1, 0), {}, true],
    [epub(1, 0), epub(1, 3000), {}, false],
    [epub(1, 0), epub(1, 3001), {}, true],
  ])("%o to %o with %o: %s", (from, to, change, expected) => {
    expect(isBigJump(from, to, view(change))).toBe(expected);
  });
});

describe("the way back after a big jump", () => {
  it("remembers the old place and saves nothing, even when the book closes", async () => {
    const { writes, queue, place, point, jump, settle } = setup({ page: 5 });
    const leave = queue.attach();
    jump({ page: 40 });
    expect(point.getShown()).toEqual({ position: { page: 5 }, chapterLabel: "One" });
    expect(place.get().furthest).toEqual({ page: 5 });
    await settle();
    window.dispatchEvent(new Event("pagehide"));
    leave();
    await settle();
    expect(writes).toEqual([]);
    expect(readUnsavedPlace(BOOK)).toBeNull();
  });

  it("saves the place read just before the jump", async () => {
    const { writes, report, jump, settle } = setup({ page: 5 });
    report({ page: 6 });
    jump({ page: 40 });
    await settle();
    expect(writes.map((write) => write.position)).toEqual([{ page: 6 }]);
  });

  it("never appears for page turns, small jumps or in Skim", () => {
    const { point, report, jump } = setup(epub(0, 7000));
    report(epub(1, 0)); // turned into the next chapter
    expect(point.getShown()).toBeNull();
    jump(epub(1, 900));
    report(epub(2, 0)); // turning on after a small jump
    expect(point.getShown()).toBeNull();
    point.setView(view({ reading: false }));
    jump(epub(5, 0));
    expect(point.getShown()).toBeNull();
  });

  it("goes back, and stays paused until the old place is on screen", async () => {
    const { writes, queue, point, report, jump, settle } = setup({ page: 5 });
    jump({ page: 40 });
    expect(point.goBack()).toEqual({ page: 5 });
    expect(point.getShown()).toBeNull();
    expect(queue.getState().paused).toBe(true);
    report({ page: 5 });
    expect(queue.getState().paused).toBe(false);
    await settle();
    expect(writes).toEqual([]);
  });

  it("resumes after three page turns, and flipping back doesn't count", async () => {
    const { writes, point, report, jump, settle } = setup({ page: 5 });
    jump({ page: 40 });
    for (const page of [41, 40, 41, 40, 41, 42]) {
      report({ page });
    }
    await settle();
    expect(point.getShown()).not.toBeNull();
    expect(writes).toEqual([]);
    report({ page: 43 });
    expect(point.getShown()).toBeNull();
    await settle();
    expect(writes.at(-1)).toMatchObject({ position: { page: 43 }, raiseFurthest: true });
  });

  it("counts whole spreads as turns", () => {
    const { point, report, jump } = setup({ page: 1 }, { pageLayout: "double" });
    jump({ page: 41 });
    for (const page of [42, 43, 44, 45]) {
      report({ page });
    }
    expect(point.getShown()).not.toBeNull();
    report({ page: 47 });
    expect(point.getShown()).toBeNull();
  });

  it("measures EPUB scrolling in pages of text, not in reports", () => {
    const { point, report, jump } = setup(epub(0, 0), { paged: false });
    jump(epub(3, 0));
    for (const offset of [400, 800, 1200, 1600, 3200, 4500]) {
      report(epub(3, offset));
    }
    expect(point.getShown()).not.toBeNull();
    report(epub(3, 4800));
    expect(point.getShown()).toBeNull();
  });

  it("keeps the first place through more jumps, and goes away when one leads home", () => {
    const { queue, point, jump } = setup({ page: 5 });
    jump({ page: 40 });
    jump({ page: 90 });
    expect(point.getShown()?.position).toEqual({ page: 5 });
    jump({ page: 6 });
    expect(point.getShown()).toBeNull();
    expect(queue.getState().paused).toBe(false);
  });

  it("lets an explicit save through while paused", async () => {
    const { writes, queue, jump, settle } = setup({ page: 5 });
    jump({ page: 40 });
    void queue.saveNow({ page: 40 });
    await settle();
    expect(writes).toMatchObject([{ position: { page: 40 }, intentional: true }]);
  });

  it("hands the old place over when it is cleared", () => {
    const { queue, point, jump } = setup({ page: 5 });
    jump({ page: 40 });
    expect(point.clear()).toEqual({ page: 5 });
    expect(point.clear()).toBeNull();
    expect(queue.getState().paused).toBe(false);
  });
});
