"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { PdfPageView, samePageSize } from "@/components/reader/pdf-page-view";
import { onScreenPages, pagesToMount } from "@/components/reader/pdf-scroll";
import { pdfAssetOptions } from "./pdf-assets";
import { canvasBitmap, deviceCanvasLimits, devicePixelRatioNow } from "./pdf-canvas";
import type { PageSize } from "./pdf-canvas";
import { swipeTurn } from "./pdf-gestures";
import { PDF_SPREAD_GAP, pdfSpreadPages, turnPdfPage } from "./page-layout";
import type { PageLayout } from "./page-layout";
import type {
  PdfBookSelection,
  ReaderApi,
  ReaderOutlineItem,
  ReaderSearchHit,
  ReaderSelectionAnchor,
  PdfFit,
  PdfReadMode,
} from "@/components/reader/reader-contract";
import { PDF_ZOOM_MAX, PDF_ZOOM_MIN } from "@/components/reader/reader-contract";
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
  /** The reader picked a page in Contents, search or the page box. Not called for page turns. */
  onJump?: (position: PdfPosition) => void;
  mode: PdfReadMode;
  pageLayout: PageLayout;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  /** Two-finger pinch finished: the zoom the reader asked for. */
  onPinchZoom?: (zoom: number) => void;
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
  /** A saved highlight was tapped; the anchor is in viewport CSS px. */
  onHighlightActivate?: (id: string, anchor: ReaderSelectionAnchor) => void;
  /** Pointer or wheel activity inside the stage (fullscreen chrome reveal). */
  onReaderInteraction?: () => void;
  onReady?: () => void;
  onError?: (message: string) => void;
  apiRef?: RefObject<ReaderApi | null>;
};

const SEARCH_HIT_LIMIT = 60;
/** Room kept beside the page for the reading gutter. */
const STAGE_PADDING = 24;
/** Smallest scale Fit width / Fit page may pick for an oversized page. */
const FIT_SCALE_MIN = 0.1;
/** Pages measured between layout updates. */
const MEASURE_BATCH = 50;

/** Page sizes in PDF units: page 1 stands in for every page that has the same or no known size. */
type PageSizes = { base: PageSize; other: ReadonlyMap<number, PageSize> };
const LETTER_SIZES: PageSizes = { base: { width: 612, height: 792 }, other: new Map() };

/** Readable reason a PDF could not be opened. */
function openErrorMessage(error: unknown): string {
  return error instanceof Error && error.name === "PasswordException"
    ? "This PDF needs a password, so it can’t be opened here."
    : "Couldn’t open this PDF. The file may be damaged.";
}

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
  onJump,
  mode,
  pageLayout,
  zoom,
  onZoomChange,
  onPinchZoom,
  fit,
  darkRender,
  onPageCount,
  onDocument,
  onOutline,
  onTextAvailable,
  onSelectionChange,
  onHighlightActivate,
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
  /** Bumped by "Try again" on a page the open document could not read. */
  const [openAttempt, setOpenAttempt] = useState(0);
  const [limits] = useState(deviceCanvasLimits);
  const [sizes, setSizes] = useState<PageSizes>(LETTER_SIZES);
  /** Where the current page sat on screen before a size update moved the pages above it. */
  const anchorRef = useRef<{ page: number; top: number } | null>(null);
  const [hostSize, setHostSize] = useState({ width: 0, height: 0 });
  const [appliedJumpToken, setAppliedJumpToken] = useState<number | null>(null);
  const visiblePages = pdfSpreadPages(page, pageCount, pageLayout);
  const firstVisiblePage = visiblePages[0] ?? page;
  const lastVisiblePage = visiblePages.at(-1) ?? page;

  const sizeOf = (n: number) => sizes.other.get(n) ?? sizes.base;
  /** Scale that fits a page (or a spread) to the stage; the manual zoom otherwise. */
  const fitScale = (width: number, height: number, gap = 0) => {
    if (fit === "custom" || !hostSize.width) {
      return zoom;
    }
    const widthScale = Math.max(1, hostSize.width - STAGE_PADDING * 2 - gap) / width;
    const next =
      fit === "width"
        ? widthScale
        : Math.min(widthScale, Math.max(1, hostSize.height - STAGE_PADDING * 2) / height);
    return Math.min(PDF_ZOOM_MAX, Math.max(FIT_SCALE_MIN, next));
  };
  // In scroll mode each page fits on its own, so one odd page never rescales the others.
  const scaleOf = (n: number) => fitScale(sizeOf(n).width, sizeOf(n).height);
  const spreadGap = lastVisiblePage !== firstVisiblePage ? PDF_SPREAD_GAP : 0;
  const spreadWidth = visiblePages.reduce((sum, n) => sum + sizeOf(n).width, 0) || 1;
  const spreadScale = fitScale(
    spreadWidth,
    Math.max(1, ...visiblePages.map((n) => sizeOf(n).height)),
    spreadGap,
  );
  const currentScale = mode === "pages" ? spreadScale : scaleOf(page);
  /** Changes with zoom, fit and stage size, but not while scrolling through mixed pages. */
  const layoutScale = fitScale(sizes.base.width, sizes.base.height);
  const fitsStage = spreadWidth * spreadScale + spreadGap + STAGE_PADDING * 2 <= hostSize.width + 1;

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

  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;

    const open = async () => {
      // pdf.js takes over the buffer it gets, so it works on a copy.
      task = getDocument({ data: data.slice(0), ...pdfAssetOptions() });
      const doc = await task.promise;
      if (cancelled) {
        return;
      }
      if (doc.numPages < 1) {
        throw new Error("PDF has no pages");
      }
      let base = LETTER_SIZES.base;
      try {
        const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
        base = { width, height };
      } catch {
        // Page 1 shows its own error; the other pages may be fine.
      }
      if (cancelled) {
        return;
      }
      pdfRef.current = doc;
      setSizes({ base, other: new Map() });
      setPdf(doc);
      setPageCount(doc.numPages);
      setPage((p) => Math.min(Math.max(1, p), doc.numPages));
      onPageCount?.(doc.numPages);
      onDocument?.(doc);
      // Document outline → the same rows the EPUB panel renders (best effort).
      try {
        const rows = await readPdfOutline(doc);
        if (!cancelled && rows.length > 0) {
          onOutline?.(rows);
        }
      } catch {
        // no usable outline
      }
    };

    const close = () => {
      // Stops the worker and every page task that is still running.
      void task?.destroy().catch(() => {
        /* Already closed. */
      });
      task = null;
    };

    void open().catch((error_: unknown) => {
      close();
      if (!cancelled) {
        const message = openErrorMessage(error_);
        setError(message);
        onError?.(message);
      }
    });

    return () => {
      cancelled = true;
      close();
      pdfRef.current = null;
      // The empty stage must not count as scrolling to page 1.
      restoringPageRef.current = pageRef.current;
      lastScrolledRef.current = null;
      setPdf(null);
      setError(null);
      onDocument?.(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, openAttempt]);

  /** Store page sizes that differ from page 1, keeping the reading place still. */
  const addSizes = useCallback((found: ReadonlyArray<[number, PageSize]>) => {
    if (found.length === 0) {
      return;
    }
    const root = scrollRef.current;
    const slot = root?.querySelector(`[data-page-slot="${pageRef.current}"]`);
    anchorRef.current =
      root && slot
        ? {
            page: pageRef.current,
            top: slot.getBoundingClientRect().top - root.getBoundingClientRect().top,
          }
        : null;
    setSizes((current) => ({
      base: current.base,
      other: new Map([...current.other, ...found]),
    }));
  }, []);

  useLayoutEffect(() => {
    const root = scrollRef.current;
    const anchor = anchorRef.current;
    anchorRef.current = null;
    if (!root || !anchor) {
      return;
    }
    const slot = root.querySelector(`[data-page-slot="${anchor.page}"]`);
    if (!slot) {
      return;
    }
    if (restoringPageRef.current === anchor.page) {
      slot.scrollIntoView({ block: "start" });
    } else {
      root.scrollTop +=
        slot.getBoundingClientRect().top - root.getBoundingClientRect().top - anchor.top;
    }
  }, [sizes]);

  const onMeasured = useCallback(
    (pageNumber: number, size: PageSize) => addSizes([[pageNumber, size]]),
    [addSizes],
  );
  const reopen = useCallback(() => setOpenAttempt((n) => n + 1), []);

  // Scroll mode reserves the real height of every page, measured in the background.
  const baseSize = sizes.base;
  useEffect(() => {
    if (!pdf || mode !== "scroll") {
      return;
    }
    let cancelled = false;
    void (async () => {
      let found: Array<[number, PageSize]> = [];
      for (let n = 2; n <= pdf.numPages && !cancelled; n++) {
        try {
          const { width, height } = (await pdf.getPage(n)).getViewport({ scale: 1 });
          if (!samePageSize({ width, height }, baseSize)) {
            found.push([n, { width, height }]);
          }
        } catch {
          // Unreadable pages keep page 1's size.
        }
        if (!cancelled && (n % MEASURE_BATCH === 0 || n === pdf.numPages)) {
          addSizes(found);
          found = [];
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, mode, baseSize, addSizes]);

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

  // Fit width / Fit page set the shown zoom; a manual zoom leaves fit mode and starts from it.
  useEffect(() => {
    if (pdf && fit !== "custom" && hostSize.width && Math.abs(zoom - currentScale) > 0.0005) {
      onZoomChange(currentScale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf, fit, hostSize.width, zoom, currentScale]);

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

  // Zoom, fit and stage changes resize every page, so go back to the top of the current one.
  useLayoutEffect(() => {
    if (mode === "scroll" && pdfRef.current) {
      scrollToPageSlot(pageRef.current);
    }
  }, [layoutScale, mode, scrollToPageSlot]);

  // A turned page starts at its top-left corner.
  useLayoutEffect(() => {
    if (mode === "pages") {
      scrollRef.current?.scrollTo(0, 0);
    }
  }, [mode, firstVisiblePage]);

  const onPageSettled = useCallback(
    (pageNumber: number) => {
      if (pageNumber !== pageRef.current) {
        return;
      }
      if (mode === "pages") {
        restoringPageRef.current = null;
      }
      if (!didOpenRef.current) {
        didOpenRef.current = true;
        readyRef.current?.();
      }
    },
    [mode],
  );

  // Arrow keys belong to a focused button, so a clicked page button hands focus to the book.
  // Keyboard users keep their place on the button.
  const focusStage = useCallback(() => {
    const active = document.activeElement;
    if (
      active instanceof HTMLButtonElement &&
      !active.matches(":focus-visible") &&
      !active.closest('[role="dialog"], [role="menu"], [data-reader-overlay]')
    ) {
      scrollRef.current?.focus({ preventScroll: true });
    }
  }, []);

  // Swipe to turn: one finger, Pages mode, and only when there is nothing to pan sideways.
  const canSwipe = mode === "pages" && fitsStage;
  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !canSwipe) {
      return;
    }
    let start: { x: number; y: number; at: number } | null = null;
    const hasSelection = () => window.getSelection()?.isCollapsed === false;
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      start =
        touch &&
        event.touches.length === 1 &&
        !hasSelection() &&
        (window.visualViewport?.scale ?? 1) <= 1.01
          ? { x: touch.clientX, y: touch.clientY, at: event.timeStamp }
          : null;
    };
    const onEnd = (event: TouchEvent) => {
      const from = start;
      const touch = event.changedTouches[0];
      start = null;
      if (!from || !touch || event.touches.length > 0 || hasSelection()) {
        return;
      }
      const direction = swipeTurn(
        touch.clientX - from.x,
        touch.clientY - from.y,
        event.timeStamp - from.at,
      );
      if (direction !== 0) {
        setPage((p) => turnPdfPage(p, pageCount, pageLayout, direction));
      }
    };
    const onCancel = () => {
      start = null;
    };
    root.addEventListener("touchstart", onStart, { passive: true });
    root.addEventListener("touchend", onEnd, { passive: true });
    root.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      root.removeEventListener("touchstart", onStart);
      root.removeEventListener("touchend", onEnd);
      root.removeEventListener("touchcancel", onCancel);
    };
  }, [canSwipe, pageCount, pageLayout]);

  // Pinch to zoom: the pages scale live under the fingers, and the real zoom is set on release.
  // The stage's touch-action keeps the browser from zooming the whole screen instead.
  const pinchRef = useRef({ scale: currentScale, onPinchZoom });
  useLayoutEffect(() => {
    pinchRef.current = { scale: currentScale, onPinchZoom };
  });
  useEffect(() => {
    const root = scrollRef.current;
    if (!root) {
      return;
    }
    let pinch: { distance: number; scale: number; ratio: number; content: HTMLElement } | null =
      null;
    const spread = (touches: TouchList) =>
      Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);
    const finish = () => {
      if (!pinch) {
        return;
      }
      const { content, scale, ratio } = pinch;
      pinch = null;
      content.style.transform = "";
      content.style.transformOrigin = "";
      if (Math.abs(ratio - 1) > 0.03) {
        pinchRef.current.onPinchZoom?.(Math.round(scale * ratio * 100) / 100);
      }
    };
    const onStart = (event: TouchEvent) => {
      const content = root.firstElementChild;
      if (event.touches.length !== 2 || !(content instanceof HTMLElement)) {
        return;
      }
      const box = content.getBoundingClientRect();
      const midX = (event.touches[0]!.clientX + event.touches[1]!.clientX) / 2;
      const midY = (event.touches[0]!.clientY + event.touches[1]!.clientY) / 2;
      content.style.transformOrigin = `${midX - box.left}px ${midY - box.top}px`;
      pinch = { distance: spread(event.touches), scale: pinchRef.current.scale, ratio: 1, content };
    };
    const onMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2) {
        return;
      }
      event.preventDefault();
      const wanted = spread(event.touches) / pinch.distance;
      pinch.ratio = Math.min(PDF_ZOOM_MAX / pinch.scale, Math.max(PDF_ZOOM_MIN / pinch.scale, wanted));
      pinch.content.style.transform = `scale(${pinch.ratio})`;
    };
    const onEnd = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        finish();
      }
    };
    root.addEventListener("touchstart", onStart, { passive: true });
    root.addEventListener("touchmove", onMove, { passive: false });
    root.addEventListener("touchend", onEnd, { passive: true });
    root.addEventListener("touchcancel", finish, { passive: true });
    return () => {
      root.removeEventListener("touchstart", onStart);
      root.removeEventListener("touchmove", onMove);
      root.removeEventListener("touchend", onEnd);
      root.removeEventListener("touchcancel", finish);
      finish();
    };
  }, []);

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
    if (!root || !pdfRef.current || !pageCount || restoringPageRef.current !== null) {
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

  /** Pages on screen now (placeholders included), so a fast scrollbar drag mounts the right ones. */
  const [onScreen, setOnScreen] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    if (!pdf || mode !== "scroll" || pageCount < 1) {
      return;
    }
    const root = scrollRef.current;
    if (!root) {
      return;
    }

    const visible = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const n = Number((entry.target as HTMLElement).dataset.pageSlot);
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
          setOnScreen(new Set(visible));
        }
      },
      { root, threshold: 0 },
    );

    for (const el of root.querySelectorAll("[data-page-slot]")) {
      observer.observe(el);
    }
    return () => observer.disconnect();
    // Slots keep their elements, so only a new list needs a new observer.
  }, [pdf, mode, pageCount]);

  // Search uses the document's own text content; image-only scans return nothing honest.
  useEffect(() => {
    if (!apiRef) {
      return;
    }
    const jumpToPage = (raw: number) => {
      if (Number.isFinite(raw) && pageCount) {
        onJump?.({ page: Math.min(Math.max(1, Math.trunc(raw)), pageCount) });
      }
      goToPage(raw);
    };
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
          if (signal.aborted || pdfRef.current !== doc) {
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
        if (hit.page) {
          jumpToPage(hit.page);
        }
      },
      next: () => {
        goToPage(turnPdfPage(page, pageCount, pageLayout, 1));
        focusStage();
      },
      prev: () => {
        goToPage(turnPdfPage(page, pageCount, pageLayout, -1));
        focusStage();
      },
      goToOutline: (item) => {
        if (item.page) {
          jumpToPage(item.page);
        }
      },
      goToPage: (n) => {
        // The Display panel's Previous and Next come through here too.
        const isTurn = [1, -1].some((step) => turnPdfPage(page, pageCount, pageLayout, step) === n);
        (isTurn ? goToPage : jumpToPage)(n);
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
  }, [
    apiRef,
    onJump,
    page,
    pageCount,
    pageLayout,
    goToPage,
    focusStage,
    onSelectionChange,
  ]);

  const pixelRatio = devicePixelRatioNow();
  const onScreenCount =
    mode === "pages" ? visiblePages.length : onScreenPages(page, onScreen, pageCount).length;
  /** Pages on screen always get a canvas; many at once share the total. */
  const maxPixels = Math.min(limits.page, Math.floor(limits.total / Math.max(1, onScreenCount)));
  const mounted =
    mode === "scroll"
      ? pagesToMount({
          page,
          visible: onScreen,
          pageCount,
          budget: limits.total,
          pixelsFor: (n) => {
            const { width, height } = sizeOf(n);
            const scale = scaleOf(n);
            const bitmap = canvasBitmap(width * scale, height * scale, pixelRatio, maxPixels);
            return bitmap.width * bitmap.height;
          },
        })
      : null;

  const renderPage = (openPdf: PDFDocumentProxy, n: number, scale: number) => (
    <PdfPageView
      key={n}
      pdf={openPdf}
      pageNumber={n}
      size={sizeOf(n)}
      scale={scale}
      maxPixels={maxPixels}
      highlights={highlights}
      bookmarked={bookmarkedPages?.has(n) ?? false}
      darkRender={darkRender}
      onPageClick={mode === "pages" && pageLayout === "double" ? setPage : undefined}
      onSelectionChange={onSelectionChange}
      onHighlightActivate={onHighlightActivate}
      onMeasured={onMeasured}
      onSettled={onPageSettled}
      onReopen={reopen}
    />
  );

  return (
    <div ref={hostRef} className="flex h-full min-h-0 w-full min-w-0 flex-col">
      {error ? (
        <div className="flex h-full items-center justify-center p-8">
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        </div>
      ) : (
        <div
          ref={scrollRef}
          tabIndex={-1}
          className="reader-desk pdf-stage min-h-0 flex-1 overflow-auto"
          data-pdf-mode={mode}
          data-page-layout={pageLayout}
          data-swipe={canSwipe || undefined}
          onScroll={mode === "scroll" ? trackScrollPage : undefined}
        >
          {mode === "pages" ? (
            <div className="mx-auto flex min-h-full w-max min-w-full items-start justify-center gap-4 p-6">
              {pdf ? visiblePages.map((n) => renderPage(pdf, n, spreadScale)) : null}
            </div>
          ) : (
            <div className="flex w-max min-w-full flex-col items-start gap-6 py-6">
              {/*
                One slot per page, each with its page's real height, keeps scrollbar math honest
                on long books. A slot is as wide as the stage (or its own page) and sticks to it
                sideways, so one wide page can't push the others off-screen.
              */}
              {pdf
                ? Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => {
                    const { width, height } = sizeOf(n);
                    const scale = scaleOf(n);
                    const row = `${width * scale + STAGE_PADDING * 2}px`;
                    return (
                      <div
                        key={n}
                        data-page-slot={n}
                        className="sticky flex shrink-0 justify-center"
                        style={{
                          width: `max(100cqw, ${row})`,
                          left: `min(0px, 100cqw - ${row})`,
                          height: height * scale,
                        }}
                      >
                        {mounted?.has(n) ? (
                          renderPage(pdf, n, scale)
                        ) : (
                          <div
                            className="bg-card flex items-center justify-center rounded-sm"
                            style={{ width: width * scale }}
                            aria-hidden
                          >
                            <span className="text-muted-foreground text-sm tabular-nums">
                              Page {n}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })
                : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
