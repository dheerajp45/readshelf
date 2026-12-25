import { afterEach, describe, expect, it, vi } from "vitest";
import {
  THUMB_RENDER_WIDTH,
  ThumbnailCache,
  ThumbnailQueue,
  renderThumbnail,
  thumbnailKeyTarget,
  thumbnailScale,
  thumbnailScrollTopFor,
  thumbnailWindow,
} from "../src/components/reader/pdf-thumbnails";

describe("ThumbnailCache", () => {
  it("evicts the least recently used page and releases its URL", () => {
    const released: Array<string> = [];
    const cache = new ThumbnailCache(3, (url) => released.push(url));
    cache.set(1, "u1");
    cache.set(2, "u2");
    cache.set(3, "u3");
    expect(cache.get(1)).toBe("u1"); // 1 becomes most recent
    cache.set(4, "u4");
    expect(released).toEqual(["u2"]);
    expect(cache.peek(2)).toBeUndefined();
    expect(cache.size).toBe(3);
  });

  it("peek does not change recency; replacing a page releases the old URL", () => {
    const released: Array<string> = [];
    const cache = new ThumbnailCache(2, (url) => released.push(url));
    cache.set(1, "a");
    cache.set(2, "b");
    cache.peek(1);
    cache.set(3, "c");
    expect(released).toEqual(["a"]);
    cache.set(3, "c2");
    expect(released).toEqual(["a", "c"]);
    cache.clear();
    expect(released).toEqual(["a", "c", "b", "c2"]);
    expect(cache.size).toBe(0);
  });

  it("caps a long book at the limit", () => {
    const cache = new ThumbnailCache(150, () => {});
    for (let page = 1; page <= 600; page++) {
      cache.set(page, `u${page}`);
    }
    expect(cache.size).toBe(150);
    expect(cache.peek(450)).toBeUndefined();
    expect(cache.peek(451)).toBe("u451");
  });
});

describe("thumbnailWindow", () => {
  it("mounts only the rows near the viewport of a 600-page book", () => {
    const win = thumbnailWindow({
      count: 600,
      rowHeight: 150,
      scrollTop: 150 * 100,
      viewportHeight: 600,
    });
    // Rows 100–103 visible, two rows overscan each side → rows 98–105.
    expect(win).toEqual({
      firstPage: 98 * 3 + 1,
      lastPage: 106 * 3,
      offsetTop: 98 * 150,
      totalHeight: 200 * 150,
    });
    expect(win.lastPage - win.firstPage + 1).toBeLessThanOrEqual(30);
  });

  it("clamps at the top and the partial last row", () => {
    expect(
      thumbnailWindow({ count: 7, rowHeight: 100, scrollTop: 0, viewportHeight: 1000 }),
    ).toEqual({ firstPage: 1, lastPage: 7, offsetTop: 0, totalHeight: 300 });
    const end = thumbnailWindow({
      count: 601,
      rowHeight: 100,
      scrollTop: 1_000_000,
      viewportHeight: 400,
    });
    expect(end.lastPage).toBe(601);
    expect(end.firstPage).toBeLessThanOrEqual(601);
  });

  it("returns nothing before layout is measured", () => {
    expect(thumbnailWindow({ count: 10, rowHeight: 0, scrollTop: 0, viewportHeight: 400 })).toEqual(
      { firstPage: 0, lastPage: 0, offsetTop: 0, totalHeight: 0 },
    );
  });
});

describe("thumbnail geometry", () => {
  it("centres the current page's row", () => {
    expect(
      thumbnailScrollTopFor({ page: 31, count: 600, rowHeight: 100, viewportHeight: 500 }),
    ).toBe(1000 - 200);
    expect(
      thumbnailScrollTopFor({ page: 1, count: 600, rowHeight: 100, viewportHeight: 500 }),
    ).toBe(0);
    expect(
      thumbnailScrollTopFor({ page: 600, count: 600, rowHeight: 100, viewportHeight: 500 }),
    ).toBe(20_000 - 500);
  });

  it("caps the pixel ratio", () => {
    expect(thumbnailScale(612, 1)).toBeCloseTo(THUMB_RENDER_WIDTH / 612);
    expect(thumbnailScale(612, 3)).toBeCloseTo((THUMB_RENDER_WIDTH * 2) / 612);
    expect(thumbnailScale(612, 0)).toBeCloseTo(THUMB_RENDER_WIDTH / 612);
    // A very tall strip is limited by height: 240 px for a 120 px wide tile.
    expect(thumbnailScale(100, 1, 20_000) * 20_000).toBeCloseTo(THUMB_RENDER_WIDTH * 2);
  });

  it("moves grid focus by column and row", () => {
    expect(thumbnailKeyTarget("ArrowRight", 3, 10)).toBe(4);
    expect(thumbnailKeyTarget("ArrowDown", 9, 10)).toBe(10);
    expect(thumbnailKeyTarget("ArrowUp", 2, 10)).toBe(1);
    expect(thumbnailKeyTarget("End", 2, 10)).toBe(10);
    expect(thumbnailKeyTarget("PageDown", 1, 100, 3, 4)).toBe(13);
    expect(thumbnailKeyTarget("Enter", 2, 10)).toBeNull();
  });
});

describe("ThumbnailQueue", () => {
  function setup({ paused = false } = {}) {
    const ticks: Array<() => void> = [];
    const started: Array<number> = [];
    const signals = new Map<number, AbortSignal>();
    const finish = new Map<number, () => void>();
    const queue = new ThumbnailQueue(
      (page, signal) => {
        started.push(page);
        signals.set(page, signal);
        return new Promise<void>((resolve) => {
          finish.set(page, resolve);
        });
      },
      (callback) => {
        ticks.push(callback);
        return () => {
          const index = ticks.indexOf(callback);
          if (index >= 0) {
            ticks.splice(index, 1);
          }
        };
      },
      { paused },
    );
    const flush = () => ticks.splice(0).forEach((tick) => tick());
    return { queue, started, signals, finish, flush, ticks };
  }

  it("waits while paused, then renders one page at a time nearest the focus first", async () => {
    const { queue, started, finish, flush, ticks } = setup({ paused: true });
    queue.setFocus(10);
    queue.request(1);
    queue.request(11);
    queue.request(9);
    expect(ticks).toHaveLength(0);
    queue.setPaused(false);
    flush();
    expect(started).toEqual([9]);
    flush();
    expect(started).toEqual([9]); // still busy
    finish.get(9)?.();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    flush();
    expect(started).toEqual([9, 11]);
  });

  it("drops scrolled-away pages and aborts a running one", () => {
    const { queue, started, signals, flush } = setup();
    queue.request(5);
    queue.request(6);
    flush();
    expect(started).toEqual([5]);
    queue.retain(20, 30);
    expect(signals.get(5)?.aborted).toBe(true);
    expect(queue.pending).toEqual([]);
    queue.request(21);
    queue.cancel(21);
    expect(queue.pending).toEqual([]);
  });

  it("stops everything on destroy", () => {
    const { queue, signals, flush, ticks } = setup();
    queue.request(1);
    flush();
    queue.request(2);
    queue.destroy();
    expect(signals.get(1)?.aborted).toBe(true);
    expect(ticks).toHaveLength(0);
    queue.request(3);
    expect(queue.pending).toEqual([]);
  });
});

describe("renderThumbnail releases page resources", () => {
  afterEach(() => vi.restoreAllMocks());

  function fakePdf() {
    let settle = { resolve: () => {}, reject: (_error: Error) => {} };
    const promise = new Promise<void>((resolve, reject) => {
      settle = { resolve: () => resolve(), reject };
    });
    const task = { promise, cancel: vi.fn(() => settle.reject(new Error("cancelled"))) };
    const page = {
      getViewport: () => ({ width: 100, height: 130 }),
      render: vi.fn(() => task),
      cleanup: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) => done(new Blob(["x"])));
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:thumb");
    const pdf: Parameters<typeof renderThumbnail>[0] = { getPage: vi.fn(async () => page as never) };
    return { pdf, page, task, settle: () => settle };
  }

  const started = async (page: { render: { mock: { calls: Array<unknown> } } }) => {
    await vi.waitFor(() => expect(page.render.mock.calls).toHaveLength(1));
  };

  it("after a finished render, not before it settles", async () => {
    const fake = fakePdf();
    const result = renderThumbnail(fake.pdf, 1, new AbortController().signal);
    await started(fake.page);
    expect(fake.page.cleanup).not.toHaveBeenCalled();
    fake.settle().resolve();
    await expect(result).resolves.toBe("blob:thumb");
    expect(fake.page.cleanup).toHaveBeenCalledTimes(1);
  });

  it("after a failed render", async () => {
    const fake = fakePdf();
    const result = renderThumbnail(fake.pdf, 1, new AbortController().signal);
    await started(fake.page);
    fake.settle().reject(new Error("bad page"));
    await expect(result).rejects.toThrow("bad page");
    expect(fake.page.cleanup).toHaveBeenCalledTimes(1);
  });

  it("after a cancelled render", async () => {
    const fake = fakePdf();
    const controller = new AbortController();
    const result = renderThumbnail(fake.pdf, 1, controller.signal);
    await started(fake.page);
    controller.abort();
    await expect(result).rejects.toThrow("cancelled");
    expect(fake.task.cancel).toHaveBeenCalled();
    expect(fake.page.cleanup).toHaveBeenCalledTimes(1);
  });
});
