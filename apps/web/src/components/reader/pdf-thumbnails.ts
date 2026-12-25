/**
 * PDF page thumbnails for the Contents panel: a small LRU of rendered images, the row
 * window for long books, a one-at-a-time idle render queue and the page painter. No pdf.js
 * runtime import (types only).
 */

import type { PDFDocumentProxy } from "pdfjs-dist";
import { releaseCanvas } from "./pdf-canvas";

export const THUMB_COLUMNS = 3;
/** Rendered images kept in memory per open document. */
export const THUMB_CACHE_LIMIT = 150;
/** CSS width the thumbnail bitmap is painted for (tiles may display a little smaller). */
export const THUMB_RENDER_WIDTH = 120;
/** Device pixel ratio cap so retina screens don't paint 3× bitmaps for tiny tiles. */
export const THUMB_MAX_PIXEL_RATIO = 2;

/** Least-recently-used map of page → object URL. Evicted URLs are released. */
export class ThumbnailCache {
  private readonly entries = new Map<number, string>();

  constructor(
    private readonly limit: number = THUMB_CACHE_LIMIT,
    private readonly release: (url: string) => void = (url) => URL.revokeObjectURL(url),
  ) {}

  get size(): number {
    return this.entries.size;
  }

  /** Read without changing recency (safe during React render). */
  peek(page: number): string | undefined {
    return this.entries.get(page);
  }

  /** Read and mark as most recently used. */
  get(page: number): string | undefined {
    const url = this.entries.get(page);
    if (url !== undefined) {
      this.entries.delete(page);
      this.entries.set(page, url);
    }
    return url;
  }

  set(page: number, url: string): void {
    const existing = this.entries.get(page);
    if (existing !== undefined) {
      this.entries.delete(page);
      if (existing !== url) {
        this.release(existing);
      }
    }
    this.entries.set(page, url);
    while (this.entries.size > this.limit) {
      const oldest = this.entries.keys().next().value as number;
      const evicted = this.entries.get(oldest);
      this.entries.delete(oldest);
      if (evicted !== undefined) {
        this.release(evicted);
      }
    }
  }

  clear(): void {
    for (const url of this.entries.values()) {
      this.release(url);
    }
    this.entries.clear();
  }
}

export type ThumbnailWindow = {
  /** First mounted page (1-based), or 0 when nothing is mounted. */
  firstPage: number;
  /** Last mounted page (inclusive), or 0 when nothing is mounted. */
  lastPage: number;
  /** Offset of the first mounted row from the top of the grid (px). */
  offsetTop: number;
  /** Height of the whole grid as if every row were mounted (px). */
  totalHeight: number;
};

/** Rows (plus overscan) that intersect the scroll viewport. Fixed row height. */
export function thumbnailWindow({
  count,
  columns = THUMB_COLUMNS,
  rowHeight,
  scrollTop,
  viewportHeight,
  overscanRows = 2,
}: {
  count: number;
  columns?: number;
  rowHeight: number;
  scrollTop: number;
  viewportHeight: number;
  overscanRows?: number;
}): ThumbnailWindow {
  if (count < 1 || columns < 1 || rowHeight <= 0) {
    return { firstPage: 0, lastPage: 0, offsetTop: 0, totalHeight: 0 };
  }
  const rows = Math.ceil(count / columns);
  const top = Math.max(0, scrollTop);
  const firstVisibleRow = Math.min(rows - 1, Math.floor(top / rowHeight));
  const endVisibleRow = Math.ceil((top + Math.max(0, viewportHeight)) / rowHeight);
  const firstRow = Math.max(0, firstVisibleRow - overscanRows);
  const endRow = Math.min(rows, Math.max(endVisibleRow, firstVisibleRow + 1) + overscanRows);
  return {
    firstPage: firstRow * columns + 1,
    lastPage: Math.min(count, endRow * columns),
    offsetTop: firstRow * rowHeight,
    totalHeight: rows * rowHeight,
  };
}

/** scrollTop that puts the row holding `page` in the middle of the viewport. */
export function thumbnailScrollTopFor({
  page,
  count,
  columns = THUMB_COLUMNS,
  rowHeight,
  viewportHeight,
}: {
  page: number;
  count: number;
  columns?: number;
  rowHeight: number;
  viewportHeight: number;
}): number {
  if (count < 1 || rowHeight <= 0) {
    return 0;
  }
  const clamped = Math.min(count, Math.max(1, Math.trunc(page)));
  const row = Math.floor((clamped - 1) / columns);
  const rows = Math.ceil(count / columns);
  const max = Math.max(0, rows * rowHeight - viewportHeight);
  return Math.min(max, Math.max(0, row * rowHeight - (viewportHeight - rowHeight) / 2));
}

/**
 * pdf.js viewport scale for a thumbnail of a page `pageWidth` points wide. Tiles are at most
 * twice as tall as wide, so very tall pages are scaled by height instead.
 */
export function thumbnailScale(
  pageWidth: number,
  devicePixelRatio: number,
  pageHeight = 0,
): number {
  const ratio = Math.min(THUMB_MAX_PIXEL_RATIO, Math.max(1, devicePixelRatio || 1));
  return (THUMB_RENDER_WIDTH * ratio) / Math.max(1, pageWidth, pageHeight / 2);
}

/** Next grid page for a key (roving focus), or null when the key isn't a grid key. */
export function thumbnailKeyTarget(
  key: string,
  page: number,
  count: number,
  columns: number = THUMB_COLUMNS,
  pageRows = 4,
): number | null {
  let next: number;
  switch (key) {
    case "ArrowRight":
      next = page + 1;
      break;
    case "ArrowLeft":
      next = page - 1;
      break;
    case "ArrowDown":
      next = page + columns;
      break;
    case "ArrowUp":
      next = page - columns;
      break;
    case "PageDown":
      next = page + columns * pageRows;
      break;
    case "PageUp":
      next = page - columns * pageRows;
      break;
    case "Home":
      next = 1;
      break;
    case "End":
      next = count;
      break;
    default:
      return null;
  }
  return Math.min(Math.max(1, count), Math.max(1, next));
}

/** Runs `callback` when the browser is idle; returns a cancel function. */
export type IdleScheduler = (callback: () => void) => () => void;

export const scheduleIdle: IdleScheduler = (callback) => {
  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(() => callback(), { timeout: 600 });
    return () => window.cancelIdleCallback(id);
  }
  const timer = setTimeout(callback, 40);
  return () => clearTimeout(timer);
};

/**
 * Low-priority render queue: one render at a time, each started from an idle callback,
 * nearest-to-focus page first. Cancelled pages are dropped (and aborted if running).
 */
export class ThumbnailQueue {
  private readonly wanted = new Set<number>();
  private active: { page: number; controller: AbortController } | null = null;
  private cancelTick: (() => void) | null = null;
  private focus = 1;
  private paused: boolean;
  private destroyed = false;

  constructor(
    private readonly run: (page: number, signal: AbortSignal) => Promise<void>,
    private readonly schedule: IdleScheduler = scheduleIdle,
    { paused = false }: { paused?: boolean } = {},
  ) {
    this.paused = paused;
  }

  get pending(): ReadonlyArray<number> {
    return [...this.wanted];
  }

  get running(): number | null {
    return this.active?.page ?? null;
  }

  setFocus(page: number): void {
    this.focus = page;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.cancelTick?.();
      this.cancelTick = null;
    } else {
      this.pump();
    }
  }

  request(page: number): void {
    if (this.destroyed || (this.active?.page === page && !this.active.controller.signal.aborted)) {
      return;
    }
    this.wanted.add(page);
    this.pump();
  }

  cancel(page: number): void {
    this.wanted.delete(page);
    if (this.active?.page === page) {
      this.active.controller.abort();
    }
  }

  /** Drop everything outside [first, last]. */
  retain(first: number, last: number): void {
    for (const page of this.wanted) {
      if (page < first || page > last) {
        this.wanted.delete(page);
      }
    }
    if (this.active && (this.active.page < first || this.active.page > last)) {
      this.active.controller.abort();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.wanted.clear();
    this.cancelTick?.();
    this.cancelTick = null;
    this.active?.controller.abort();
    this.active = null;
  }

  private pickNext(): number | null {
    let best: number | null = null;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const page of this.wanted) {
      const distance = Math.abs(page - this.focus);
      if (distance < bestDistance || (distance === bestDistance && best !== null && page < best)) {
        best = page;
        bestDistance = distance;
      }
    }
    return best;
  }

  private pump(): void {
    if (this.destroyed || this.paused || this.active || this.cancelTick || !this.wanted.size) {
      return;
    }
    this.cancelTick = this.schedule(() => {
      this.cancelTick = null;
      if (this.destroyed || this.paused || this.active) {
        return;
      }
      const page = this.pickNext();
      if (page === null) {
        return;
      }
      this.wanted.delete(page);
      const controller = new AbortController();
      const job = { page, controller };
      this.active = job;
      void this.run(page, controller.signal)
        .catch(() => {
          /* A failed or cancelled thumbnail keeps its placeholder. */
        })
        .finally(() => {
          if (this.active === job) {
            this.active = null;
          }
          this.pump();
        });
    });
  }
}

/** Paint one page small, off-screen, and hand back an object URL (null if cancelled). */
export async function renderThumbnail(
  pdf: Pick<PDFDocumentProxy, "getPage">,
  pageNumber: number,
  signal: AbortSignal,
): Promise<string | null> {
  const page = await pdf.getPage(pageNumber);
  let canvas: HTMLCanvasElement | null = null;
  try {
    if (signal.aborted) {
      return null;
    }
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: thumbnailScale(base.width, window.devicePixelRatio, base.height),
    });
    canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) {
      return null;
    }
    const task = page.render({ canvas, canvasContext: context, viewport });
    const abort = () => task.cancel();
    signal.addEventListener("abort", abort, { once: true });
    try {
      await task.promise;
    } finally {
      signal.removeEventListener("abort", abort);
    }
    if (signal.aborted) {
      return null;
    }
    const painted = canvas;
    const blob = await new Promise<Blob | null>((resolve) => {
      painted.toBlob(resolve, "image/webp", 0.85);
    });
    return blob && !signal.aborted ? URL.createObjectURL(blob) : null;
  } finally {
    if (canvas) {
      releaseCanvas(canvas);
    }
    // pdf.js keeps the operator list and decoded images until told otherwise. It refuses
    // (and retries later) while another render of this page, e.g. the reader's, is running.
    page.cleanup();
  }
}
