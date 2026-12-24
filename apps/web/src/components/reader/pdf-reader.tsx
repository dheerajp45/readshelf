"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PdfPageView } from "@/components/reader/pdf-page-view";
import { PDF_SCROLL_WINDOW } from "@/components/reader/pdf-scroll";
import { PDF_SPREAD_GAP, pdfSpreadPages, turnPdfPage } from "./page-layout";
import type { PageLayout } from "./page-layout";
import type {
  PdfBookSelection,
  ReaderApi,
  ReaderOutlineItem,
  ReaderSearchHit,
  PdfFit,
  PdfReadMode,
} from "@/components/reader/reader-contract";
import {
  shouldIgnoreReaderKey,
  pageTurnFor,
  scrollTargetFor,
} from "@/components/reader/reader-keys";
import type { Highlight } from "@/lib/api";
import type { PdfHighlightRect } from "@/lib/highlight-colors";
import type { PdfPosition } from "@/lib/progress";
import "./pdf-text-layer.css";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

type PdfHighlight = Pick<Highlight, "id" | "color"> & {
  position: { page: number; rects?: Array<PdfHighlightRect> };
};

type Props = {
  data: ArrayBuffer;
  initialPage: number;
  highlights: Array<PdfHighlight>;
  /** Page numbers that have a bookmark (ribbon marker). */
  bookmarkedPages?: ReadonlySet<number>;
  onPosition: (position: PdfPosition) => void;
  /** External jump (e.g. leave Skim → restore Read point). Token must change each jump. */
  jumpTo?: { page: number; token: number } | null;
  mode: PdfReadMode;
  pageLayout: PageLayout;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  fit: PdfFit;
  darkRender: boolean;
  onPageCount?: (count: number) => void;
  /** The open pdf.js document (null when closed) — reused for Contents thumbnails (D085). */
  onDocument?: (doc: PDFDocumentProxy | null) => void;
  /** PDF outline (bookmarks in the document), flattened for the Contents panel. */
  onOutline?: (items: Array<ReaderOutlineItem>) => void;
  /** False when the PDF has no text layer (scans) — search and selection are unavailable. */
  onTextAvailable?: (available: boolean) => void;
  onSelectionChange?: (selection: PdfBookSelection | null) => void;
  /** Pointer or wheel activity inside the stage (fullscreen chrome reveal). */
  onReaderInteraction?: () => void;
  onReady?: () => void;
  onError?: (message: string) => void;
  apiRef?: RefObject<ReaderApi | null>;
};

const SCROLL_WINDOW = PDF_SCROLL_WINDOW;
export const PDF_ZOOM_MIN = 0.5;
export const PDF_ZOOM_MAX = 3;
const SEARCH_HIT_LIMIT = 60;
/** Room kept beside the page for the reading gutter. */
const STAGE_PADDING = 24;

type PdfOutlineNode = {
  title: string;
  dest: string | Array<unknown> | null;
  items?: Array<PdfOutlineNode>;
};

/** Flatten a PDF outline (document bookmarks) into Contents rows with page targets. */
async function readPdfOutline(doc: PDFDocumentProxy): Promise<Array<ReaderOutlineItem>> {
  const outline = (await doc.getOutline()) as Array<PdfOutlineNode> | null;
  if (!outline || outline.length === 0) {
    return [];
  }

  const rows: Array<ReaderOutlineItem> = [];
  let counter = 0;

  const pageFor = async (dest: PdfOutlineNode["dest"]): Promise<number | null> => {
    if (!dest) {
      return null;
    }
    try {
      const resolved = typeof dest === "string" ? await doc.getDestination(dest) : dest;
      if (!Array.isArray(resolved) || resolved.length === 0) {
        return null;
      }
      const ref = resolved[0];
      if (typeof ref === "number") {
        return ref + 1;
      }
      if (ref && typeof ref === "object") {
        const index = await doc.getPageIndex(
          ref as Parameters<PDFDocumentProxy["getPageIndex"]>[0],
        );
        return index + 1;
      }
    } catch {
      // destination could not be resolved
    }
    return null;
  };

  const walk = async (nodes: Array<PdfOutlineNode>, depth: number) => {
    for (const node of nodes) {
      const page = await pageFor(node.dest);
      const label = node.title?.replaceAll(/\s+/g, " ").trim();
      if (label && page) {
        counter += 1;
        rows.push({ id: `pdf-outline-${counter}`, label, depth, page });
      }
      if (node.items?.length) {
        await walk(node.items, depth + 1);
      }
    }
  };

  await walk(outline, 0);
  return rows;
}

export function PdfReader({
  data,
  initialPage,
  highlights,
  bookmarkedPages,
  onPosition,
  jumpTo,
  mode,
  pageLayout,
  zoom,
  onZoomChange,
  fit,
  darkRender,
  onPageCount,
  onDocument,
  onOutline,
  onTextAvailable,
  onSelectionChange,
  onReaderInteraction,
  onReady,
  onError,
  apiRef,
}: Props) {
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  /** Page the scroll container was last moved to (see the scroll driver effect). */
  const lastScrolledRef = useRef<number | null>(null);
  const lastScrolledJumpRef = useRef<number | null>(null);
  const restoringPageRef = useRef<number | null>(initialPage);
  const pageRef = useRef(initialPage);
  const readyRef = useRef(onReady);
  const didOpenRef = useRef(false);
  const onPositionRef = useRef(onPosition);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [pageCount, setPageCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** Approximate CSS height per page for scroll placeholders (updated after first render). */
  const [pageHeight, setPageHeight] = useState(900);
  /** Unscaled page width of page 1, used by Fit width / Fit page. */
  const [baseWidth, setBaseWidth] = useState(612);
  const [hostSize, setHostSize] = useState({ width: 0, height: 0 });
  const [appliedJumpToken, setAppliedJumpToken] = useState<number | null>(null);
  const visiblePages = pdfSpreadPages(page, pageCount, pageLayout);
  const firstVisiblePage = visiblePages[0] ?? page;
  const lastVisiblePage = visiblePages.at(-1) ?? page;
  const [fitSize, setFitSize] = useState({ width: 612, height: 792 });

  useEffect(() => {
    if (!pdf) {
      return;
    }
    let cancelled = false;
    const pages = pdfSpreadPages(page, pdf.numPages, pageLayout);
    void Promise.all(
      pages.map(async (number) => {
        const current = await pdf.getPage(number);
        return current.getViewport({ scale: 1 });
      }),
    )
      .then((sizes) => {
        if (!cancelled) {
          setFitSize({
            width: sizes.reduce((sum, size) => sum + size.width, 0),
            height: Math.max(...sizes.map((size) => size.height)),
          });
        }
      })
      .catch(() => {
        /* Keep the last measured fit if a page cannot be read. */
      });
    return () => {
      cancelled = true;
    };
  }, [pdf, page, pageLayout]);

  // Apply external jumps during render (React-recommended; avoids set-state-in-effect)
  if (jumpTo && jumpTo.token !== appliedJumpToken) {
    setAppliedJumpToken(jumpTo.token);
    if (Number.isFinite(jumpTo.page)) {
      setPage(Math.min(pageCount || Infinity, Math.max(1, Math.trunc(jumpTo.page))));
    }
  }

  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);

  useLayoutEffect(() => {
    pageRef.current = page;
    readyRef.current = onReady;
  }, [page, onReady]);

  useLayoutEffect(() => {
    restoringPageRef.current = pageRef.current;
  }, [zoom, mode]);

  useEffect(() => {
    let cancelled = false;
    const task = getDocument({ data: data.slice(0) });
    void task.promise
      .then(async (doc) => {
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        pdfRef.current = doc;
        setPdf(doc);
        setPageCount(doc.numPages);
        onPageCount?.(doc.numPages);
        onDocument?.(doc);
        setPage((p) => Math.min(Math.max(1, p), doc.numPages));
        try {
          const first = await doc.getPage(1);
          if (cancelled) {
            return;
          }
          const viewport = first.getViewport({ scale: 1 });
          setBaseWidth(viewport.width);
        } catch {
          // keep default letter size
        }
        // Document outline → the same rows the EPUB panel renders (best effort).
        try {
          const rows = await readPdfOutline(doc);
          if (!cancelled && rows.length > 0) {
            onOutline?.(rows);
          }
        } catch {
          // no usable outline
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Couldn't open this PDF.");
          onError?.("Couldn't open this PDF.");
        }
      });
    return () => {
      cancelled = true;
      void task.destroy();
      void pdfRef.current?.cleanup();
      pdfRef.current = null;
      setPdf(null);
      onDocument?.(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  useEffect(() => {
    if (pdf && page <= pdf.numPages) {
      onPositionRef.current({ page });
    }
  }, [page, pdf]);

  useEffect(() => {
    if (!pdf) {
      return;
    }
    let cancelled = false;
    void pdf
      .getPage(page)
      .then((current) => current.getTextContent())
      .then((text) => {
        if (!cancelled) {
          onTextAvailable?.(text.items.some((item) => "str" in item && item.str.trim().length > 0));
        }
      })
      .catch(() => {
        /* Unknown text availability is not evidence of a scan. */
      });
    return () => {
      cancelled = true;
    };
  }, [pdf, page, onTextAvailable]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }
    const update = () => setHostSize({ width: host.clientWidth, height: host.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !onReaderInteraction) {
      return;
    }
    const notify = () => onReaderInteraction();
    host.addEventListener("pointerdown", notify);
    host.addEventListener("wheel", notify, { passive: true });
    return () => {
      host.removeEventListener("pointerdown", notify);
      host.removeEventListener("wheel", notify);
    };
  }, [onReaderInteraction]);

  // Fit width / Fit page derive scale from the stage; a manual zoom leaves fit mode.
  useEffect(() => {
    if (fit === "custom" || !hostSize.width || !baseWidth) {
      return;
    }
    const gap = lastVisiblePage !== firstVisiblePage ? PDF_SPREAD_GAP : 0;
    const available = Math.max(1, hostSize.width - STAGE_PADDING * 2 - gap);
    const widthScale = available / fitSize.width;
    const next =
      fit === "width"
        ? widthScale
        : Math.min(widthScale, Math.max(1, hostSize.height - STAGE_PADDING * 2) / fitSize.height);
    onZoomChange(Math.min(PDF_ZOOM_MAX, Math.max(0.1, next)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit, hostSize.width, hostSize.height, baseWidth, fitSize, firstVisiblePage, lastVisiblePage]);

  const scrollToPageSlot = useCallback((pageNumber: number) => {
    restoringPageRef.current = pageNumber;
    const run = () => {
      const root = scrollRef.current;
      const target = root?.querySelector(`[data-page-slot="${pageNumber}"]`);
      target?.scrollIntoView({ block: "start" });
      requestAnimationFrame(() => {
        if (restoringPageRef.current === pageNumber) {
          restoringPageRef.current = null;
        }
      });
    };
    // Double rAF: wait until page slots from this paint are in the DOM
    requestAnimationFrame(() => requestAnimationFrame(run));
  }, []);

  const onPageRendered = useCallback(
    (pageNumber: number) => {
      if (pageNumber !== pageRef.current) {
        return;
      }
      if (mode === "scroll" && restoringPageRef.current !== null) {
        scrollToPageSlot(pageNumber);
      } else if (mode === "pages") {
        restoringPageRef.current = null;
      }
      if (!didOpenRef.current) {
        didOpenRef.current = true;
        readyRef.current?.();
      }
    },
    [mode, scrollToPageSlot],
  );

  const goToPage = useCallback(
    (raw: number | string) => {
      const n = typeof raw === "number" ? raw : Number.parseInt(String(raw).trim(), 10);
      if (!Number.isFinite(n) || !pageCount) {
        return;
      }
      const next = Math.min(Math.max(1, Math.trunc(n)), pageCount);
      setPage(next);
      if (mode === "scroll") {
        lastScrolledRef.current = next;
        scrollToPageSlot(next);
      }
    },
    [mode, pageCount, scrollToPageSlot],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Don't hijack keys while the user is typing in the page-number field.
      if (shouldIgnoreReaderKey(e) || !pdfRef.current) {
        return;
      }

      const direction = pageTurnFor(e.key);
      if (mode === "pages") {
        if (direction === 0) {
          return;
        }
        e.preventDefault();
        setPage((p) => turnPdfPage(p, pageCount, pageLayout, direction));
        return;
      }

      // Scroll mode: arrows must move the stage container itself.
      const root = scrollRef.current;
      if (!root) {
        return;
      }
      const next = scrollTargetFor(e.key, root);
      if (next === null) {
        return;
      }
      e.preventDefault();
      root.scrollTo({ top: next, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, pageCount, pageLayout]);

  // One scroll driver: move the DOM when the page changed for a reason other than
  // scrolling itself (mode switch, saved-page restore, jump, typed page). Scrolling
  // updates lastScrolledRef via trackScrollPage, so this never fights the user.
  useEffect(() => {
    if (mode === "pages") {
      lastScrolledRef.current = null;
      return;
    }
    if (!pdf || pageCount < 1) {
      return;
    }
    const jumpPending =
      appliedJumpToken !== null && appliedJumpToken !== lastScrolledJumpRef.current;
    if (!jumpPending && lastScrolledRef.current === page) {
      return;
    }
    lastScrolledRef.current = page;
    lastScrolledJumpRef.current = appliedJumpToken;
    scrollToPageSlot(page);
  }, [mode, pdf, pageCount, page, appliedJumpToken, scrollToPageSlot]);

  // At high zoom even a page filling the whole screen can be less than 40% visible.
  // Track the reading area's midpoint, independent of zoom and horizontal panning.
  function trackScrollPage() {
    const root = scrollRef.current;
    if (!root || !pageCount || restoringPageRef.current !== null) {
      return;
    }
    const middle = root.getBoundingClientRect().top + root.clientHeight / 2;
    let target: number;
    if (root.scrollTop <= 0) {
      target = 1;
    } else if (root.scrollTop + root.clientHeight >= root.scrollHeight - 1) {
      target = pageCount;
    } else {
      const slots = root.querySelectorAll<HTMLElement>("[data-page-slot]");
      let best = page;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const slot of slots) {
        const bounds = slot.getBoundingClientRect();
        const n = Number(slot.dataset.pageSlot);
        if (!Number.isFinite(n)) {
          continue;
        }
        if (middle >= bounds.top && middle <= bounds.bottom) {
          best = n;
          break;
        }
        // Gaps between slots: pick the nearest page so a fast drag still updates `page`.
        const dist = middle < bounds.top ? bounds.top - middle : middle - bounds.bottom;
        if (dist < bestDist) {
          bestDist = dist;
          best = n;
        }
      }
      target = best;
    }
    if (target !== pageRef.current) {
      lastScrolledRef.current = target;
      setPage(target);
    }
  }

  // Pages near the viewport (placeholders included) — fixes chrome at p.9 while scroll stuck at top
  const [nearViewport, setNearViewport] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    if (!pdf || mode !== "scroll" || pageCount < 1) {
      return;
    }
    const root = scrollRef.current;
    if (!root) {
      return;
    }

    // Keep the visible set across page changes so a fast scrollbar drag still mounts
    // pages around the real viewport while React catches up on `page`.
    const visible = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const raw = (entry.target as HTMLElement).dataset.pageSlot;
          const n = raw ? Number(raw) : Number.NaN;
          if (!Number.isFinite(n)) {
            continue;
          }
          if (entry.isIntersecting) {
            if (!visible.has(n)) {
              visible.add(n);
              changed = true;
            }
          } else if (visible.delete(n)) {
            changed = true;
          }
        }
        if (changed) {
          setNearViewport(new Set(visible));
        }
      },
      { root, rootMargin: "120% 0px", threshold: 0 },
    );

    for (const el of root.querySelectorAll("[data-page-slot]")) {
      observer.observe(el);
    }
    return () => observer.disconnect();
    // Re-bind when the slot list or slot height changes — not on every `page` tick.
  }, [pdf, mode, pageCount, pageHeight]);

  // Measure a rendered page to size scroll placeholders (page only; column gap is separate).
  useEffect(() => {
    if (!pdf || mode !== "scroll") {
      return;
    }
    const el = scrollRef.current?.querySelector(".pdf-page") as HTMLElement | null;
    if (el?.offsetHeight) {
      setPageHeight(el.offsetHeight);
    }
  }, [pdf, mode, zoom, page]);

  // Search uses the document's own text content; image-only scans return nothing honest.
  useEffect(() => {
    if (!apiRef) {
      return;
    }
    const api: ReaderApi = {
      search: async (rawQuery, signal) => {
        const doc = pdfRef.current;
        const query = rawQuery.replaceAll(/\s+/g, " ").trim().toLowerCase();
        if (!doc || query.length < 2) {
          return { hits: [] };
        }
        const hits: Array<ReaderSearchHit> = [];
        let textless = 0;
        let capped = false;
        for (let n = 1; n <= doc.numPages; n++) {
          if (signal.aborted) {
            break;
          }
          if (hits.length >= SEARCH_HIT_LIMIT) {
            capped = true;
            break;
          }
          try {
            const pdfPage = await doc.getPage(n);
            const content = await pdfPage.getTextContent();
            const pageText = content.items
              .map((item) => ("str" in item ? item.str : ""))
              .join(" ")
              .replaceAll(/\s+/g, " ")
              .trim();
            if (!pageText) {
              textless += 1;
              continue;
            }
            const lower = pageText.toLowerCase();
            let at = lower.indexOf(query);
            let found = 0;
            while (at >= 0 && found < 6 && hits.length < SEARCH_HIT_LIMIT) {
              const start = Math.max(0, at - 46);
              const end = Math.min(pageText.length, at + query.length + 96);
              hits.push({
                id: `page-${n}-${at}`,
                label: `Page ${n}`,
                excerpt: `${start > 0 ? "…" : ""}${pageText.slice(start, end)}${
                  end < pageText.length ? "…" : ""
                }`,
                page: n,
              });
              found += 1;
              at = lower.indexOf(query, at + query.length);
            }
          } catch {
            // unreadable page — keep searching the rest
          }
        }
        if (capped) {
          return { hits, note: `Showing the first ${SEARCH_HIT_LIMIT} matches.` };
        }
        if (hits.length === 0 && textless >= Math.max(1, Math.floor(doc.numPages * 0.6))) {
          return {
            hits,
            note: "This PDF appears to be scanned images. Text search isn't available, but page bookmarks and notes still work.",
          };
        }
        return { hits };
      },
      jumpToHit: (hit) => {
        if (!hit.page) {
          return;
        }
        setPage(hit.page);
        if (mode === "scroll") {
          lastScrolledRef.current = hit.page;
          scrollToPageSlot(hit.page);
        }
      },
      next: () => goToPage(turnPdfPage(page, pageCount, pageLayout, 1)),
      prev: () => goToPage(turnPdfPage(page, pageCount, pageLayout, -1)),
      goToOutline: (item) => {
        if (item.page) {
          goToPage(item.page);
        }
      },
      goToPage: (n) => {
        goToPage(n);
      },
      clearSelection: () => {
        window.getSelection()?.removeAllRanges();
        onSelectionChange?.(null);
      },
    };
    apiRef.current = api;
    return () => {
      if (apiRef.current === api) {
        apiRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiRef, mode, page, pageCount, pageLayout, goToPage, scrollToPageSlot, onSelectionChange]);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      </div>
    );
  }

  const from = Math.max(1, page - SCROLL_WINDOW);
  const to = Math.min(pageCount, page + SCROLL_WINDOW);

  function isMountedPage(n: number): boolean {
    if (n >= from && n <= to) {
      return true;
    }
    // Also mount anything near the real scroll viewport (and a small pad)
    for (const v of nearViewport) {
      if (Math.abs(v - n) <= 2) {
        return true;
      }
    }
    return false;
  }

  return (
    <div ref={hostRef} className="flex h-full min-h-0 w-full min-w-0 flex-col">
      <div
        ref={scrollRef}
        className="reader-desk min-h-0 flex-1 overflow-auto"
        data-pdf-mode={mode}
        data-page-layout={pageLayout}
        onScroll={mode === "scroll" ? trackScrollPage : undefined}
      >
        {mode === "pages" ? (
          <div className="mx-auto flex min-h-full w-max min-w-full items-start justify-center gap-4 p-6">
            {pdf &&
              visiblePages.map((number) => (
                <PdfPageView
                  key={number}
                  pdf={pdf}
                  pageNumber={number}
                  onPageClick={pageLayout === "double" ? setPage : undefined}
                  scale={zoom}
                  highlights={highlights}
                  bookmarked={bookmarkedPages?.has(number) ?? false}
                  darkRender={darkRender}
                  onSelectionChange={onSelectionChange}
                  onRendered={onPageRendered}
                />
              ))}
          </div>
        ) : (
          <div className="mx-auto flex w-max min-w-full flex-col items-center gap-6 p-6">
            {/*
              One slot per page keeps scrollbar math honest on long books. Giant before/after
              spacers drifted vs flex gap, so fast drags landed on empty "Page N" shells.
              Only nearby slots mount a canvas; the rest stay cheap placeholders.
            */}
            {pdf &&
              Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => {
                const active = isMountedPage(n);
                return (
                  <div
                    key={n}
                    data-page-slot={n}
                    className="flex w-full shrink-0 justify-center"
                    style={{ minHeight: pageHeight }}
                  >
                    {active ? (
                      <PdfPageView
                        pdf={pdf}
                        pageNumber={n}
                        scale={zoom}
                        highlights={highlights}
                        bookmarked={bookmarkedPages?.has(n) ?? false}
                        darkRender={darkRender}
                        onSelectionChange={onSelectionChange}
                        onRendered={onPageRendered}
                      />
                    ) : (
                      <div
                        className="bg-card flex w-full max-w-[720px] items-center justify-center rounded-sm"
                        style={{ height: pageHeight }}
                        aria-hidden
                      >
                        <span className="text-muted-foreground text-sm tabular-nums">Page {n}</span>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}
