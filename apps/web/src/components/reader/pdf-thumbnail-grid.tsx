"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { cn } from "@/lib/utils";
import {
  THUMB_COLUMNS,
  ThumbnailCache,
  ThumbnailQueue,
  renderThumbnail,
  thumbnailKeyTarget,
  thumbnailScrollTopFor,
  thumbnailWindow,
} from "./pdf-thumbnails";
import "./pdf-thumbnails.css";

/** Grid geometry (px). Keep in step with pdf-thumbnails.css. */
const GRID_PADDING_X = 16;
const GRID_PADDING_Y = 12;
const COLUMN_GAP = 8;
const ROW_GAP = 12;
const LABEL_HEIGHT = 22;
/** US Letter until page 1 is measured. */
const DEFAULT_ASPECT = 792 / 612;

/** One cache per open document, shared by the desktop panel and the mobile sheet. */
const caches = new WeakMap<PDFDocumentProxy, ThumbnailCache>();

function cacheFor(pdf: PDFDocumentProxy): ThumbnailCache {
  let cache = caches.get(pdf);
  if (!cache) {
    cache = new ThumbnailCache();
    caches.set(pdf, cache);
  }
  return cache;
}

/** Release every thumbnail image of a document that is being closed. */
export function releasePdfThumbnails(pdf: PDFDocumentProxy): void {
  caches.get(pdf)?.clear();
  caches.delete(pdf);
}

type Props = {
  pdf: PDFDocumentProxy;
  pageCount: number;
  /** Page the reader is on (scroll target when the grid opens). */
  currentPage: number;
  /** Every page on screen now (both pages of a spread). */
  visiblePages: ReadonlyArray<number>;
  /** False until the reader's own page has rendered; thumbnails wait for it. */
  ready: boolean;
  onSelect: (page: number) => void;
  id?: string;
  labelledBy?: string;
};

/**
 * Windowed 3-column page grid. Only rows near the viewport are mounted; only tiles that
 * intersect it are rendered, one at a time at idle priority, from the already-open document.
 */
export function PdfThumbnailGrid({
  pdf,
  pageCount,
  currentPage,
  visiblePages,
  ready,
  onSelect,
  id,
  labelledBy,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const cache = cacheFor(pdf);
  const [, setLanded] = useState(0);
  const [aspect, setAspect] = useState(DEFAULT_ASPECT);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [scrollTop, setScrollTop] = useState(0);
  const [focusPage, setFocusPage] = useState<number | null>(null);
  const pendingFocus = useRef<number | null>(null);
  const didInitialScroll = useRef(false);
  const queueRef = useRef<ThumbnailQueue | null>(null);

  const columnWidth = Math.max(
    0,
    (viewport.width - GRID_PADDING_X * 2 - COLUMN_GAP * (THUMB_COLUMNS - 1)) / THUMB_COLUMNS,
  );
  const frameHeight = Math.round(columnWidth * aspect);
  const rowHeight = columnWidth > 0 ? frameHeight + LABEL_HEIGHT + ROW_GAP : 0;
  const win = thumbnailWindow({
    count: pageCount,
    rowHeight,
    scrollTop: Math.max(0, scrollTop - GRID_PADDING_Y),
    viewportHeight: viewport.height,
  });
  const visible = useMemo(() => new Set(visiblePages), [visiblePages]);

  // Page 1 sets the tile shape; mixed sizes fit inside it.
  useEffect(() => {
    let cancelled = false;
    void pdf
      .getPage(1)
      .then((page) => {
        const box = page.getViewport({ scale: 1 });
        if (!cancelled && box.width > 0) {
          setAspect(Math.min(2, Math.max(0.5, box.height / box.width)));
        }
      })
      .catch(() => {
        /* Keep the default shape. */
      });
    return () => {
      cancelled = true;
    };
  }, [pdf]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) {
      return;
    }
    const update = () => setViewport({ width: root.clientWidth, height: root.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  // One low-priority queue per document; it renders nothing until the reader is ready.
  useEffect(() => {
    const queue = new ThumbnailQueue(
      async (page, signal) => {
        const url = await renderThumbnail(pdf, page, signal);
        if (!url) {
          return;
        }
        if (signal.aborted) {
          URL.revokeObjectURL(url);
          return;
        }
        cache.set(page, url);
        setLanded((n) => n + 1);
      },
      undefined,
      { paused: true },
    );
    queueRef.current = queue;
    return () => {
      queue.destroy();
      if (queueRef.current === queue) {
        queueRef.current = null;
      }
    };
  }, [pdf, cache]);

  useEffect(() => {
    queueRef.current?.setPaused(!ready);
  }, [ready, pdf]);

  // Open on the current page (once the row height is known).
  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root || didInitialScroll.current || rowHeight <= 0 || viewport.height <= 0) {
      return;
    }
    didInitialScroll.current = true;
    root.scrollTop =
      GRID_PADDING_Y +
      thumbnailScrollTopFor({
        page: currentPage,
        count: pageCount,
        rowHeight,
        viewportHeight: viewport.height,
      });
  }, [rowHeight, viewport.height, currentPage, pageCount]);

  // Render what is actually on screen; drop work for tiles that scrolled away.
  const { firstPage, lastPage } = win;
  useEffect(() => {
    const root = scrollRef.current;
    const queue = queueRef.current;
    if (!root || !queue || firstPage < 1) {
      return;
    }
    queue.retain(firstPage, lastPage);
    queue.setFocus(Math.round((firstPage + lastPage) / 2));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = Number((entry.target as HTMLElement).dataset.thumbPage);
          if (!Number.isFinite(page)) {
            continue;
          }
          if (!entry.isIntersecting) {
            queue.cancel(page);
          } else if (cache.get(page) === undefined) {
            queue.request(page);
          }
        }
      },
      { root, rootMargin: "25% 0px", threshold: 0 },
    );
    for (const tile of root.querySelectorAll("[data-thumb-page]")) {
      observer.observe(tile);
    }
    return () => observer.disconnect();
  }, [firstPage, lastPage, rowHeight, cache, pdf]);

  // Keyboard moves focus to a tile that may not be mounted yet; focus it once it is.
  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) {
      return;
    }
    const tile = scrollRef.current?.querySelector<HTMLElement>(`[data-thumb-page="${target}"]`);
    if (tile) {
      pendingFocus.current = null;
      tile.focus({ preventScroll: true });
    }
  }, [focusPage, firstPage, lastPage]);

  const onScroll = useCallback(() => {
    const root = scrollRef.current;
    if (root) {
      setScrollTop(root.scrollTop);
    }
  }, []);

  function revealPage(page: number) {
    const root = scrollRef.current;
    if (!root || rowHeight <= 0) {
      return;
    }
    const top = GRID_PADDING_Y + Math.floor((page - 1) / THUMB_COLUMNS) * rowHeight;
    if (top < root.scrollTop) {
      root.scrollTop = top;
    } else if (top + rowHeight > root.scrollTop + root.clientHeight) {
      root.scrollTop = top + rowHeight - root.clientHeight;
    }
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const from = Number((event.target as HTMLElement).dataset?.thumbPage);
    if (!Number.isFinite(from)) {
      return;
    }
    const rowsPerView = rowHeight > 0 ? Math.max(1, Math.floor(viewport.height / rowHeight)) : 4;
    const next = thumbnailKeyTarget(event.key, from, pageCount, THUMB_COLUMNS, rowsPerView);
    if (next === null) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    setFocusPage(next);
    pendingFocus.current = next;
    revealPage(next);
  }

  const inWindow = (page: number | null): page is number =>
    page !== null && page >= firstPage && page <= lastPage;
  const tabbable = inWindow(focusPage)
    ? focusPage
    : inWindow(currentPage)
      ? currentPage
      : firstPage;

  const tiles: Array<number> = [];
  for (let page = firstPage; page >= 1 && page <= lastPage; page++) {
    tiles.push(page);
  }

  return (
    <div
      ref={scrollRef}
      id={id}
      role="tabpanel"
      aria-labelledby={labelledBy}
      className="reader-panel-body pdf-thumbs"
      onScroll={onScroll}
    >
      <div
        className="pdf-thumbs-track"
        style={{ height: win.totalHeight ? win.totalHeight - ROW_GAP : undefined }}
      >
        <div
          role="list"
          aria-label={`Pages, ${pageCount} in total`}
          className="pdf-thumbs-grid"
          style={{
            transform: `translateY(${win.offsetTop}px)`,
            gridAutoRows: rowHeight ? `${rowHeight - ROW_GAP}px` : undefined,
          }}
          onKeyDown={onKeyDown}
        >
          {tiles.map((page) => {
            const url = cache.peek(page);
            const isVisible = visible.has(page);
            return (
              <div role="listitem" key={page} aria-posinset={page} aria-setsize={pageCount}>
                <button
                  type="button"
                  className={cn("pdf-thumb", isVisible && "is-current")}
                  data-thumb-page={page}
                  aria-label={`Page ${page}`}
                  aria-current={isVisible ? "page" : undefined}
                  tabIndex={page === tabbable ? 0 : -1}
                  onFocus={() => setFocusPage(page)}
                  onClick={() => {
                    setFocusPage(page);
                    onSelect(page);
                  }}
                >
                  <span className="pdf-thumb-frame" style={{ height: frameHeight || undefined }}>
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- local object URL
                      <img src={url} alt="" draggable={false} decoding="async" />
                    ) : (
                      <span className="pdf-thumb-skeleton" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                        <span />
                      </span>
                    )}
                  </span>
                  <span className="pdf-thumb-number" aria-hidden="true">
                    {page}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
