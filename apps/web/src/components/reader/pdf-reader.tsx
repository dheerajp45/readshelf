"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, GalleryVertical, Minus, Plus } from "lucide-react";
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfPageView } from "@/components/reader/pdf-page-view";
import { PDF_SCROLL_WINDOW } from "@/components/reader/pdf-scroll";
import { isTypingTarget, pageTurnFor, scrollTargetFor } from "@/components/reader/reader-keys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Highlight } from "@/lib/api";
import type { PdfHighlightRect } from "@/lib/highlight-colors";
import type { PdfPosition } from "@/lib/progress";
import { cn } from "@/lib/utils";
import "./pdf-text-layer.css";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

export type PdfReadMode = "pages" | "scroll";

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
  onTextSelected?: (selection: {
    text: string;
    page: number;
    rects: Array<PdfHighlightRect>;
  }) => void;
};

const SCROLL_WINDOW = PDF_SCROLL_WINDOW;

export function PdfReader({
  data,
  initialPage,
  highlights,
  bookmarkedPages,
  onPosition,
  jumpTo,
  onTextSelected,
}: Props) {
  const pdfRef = useRef<PDFDocumentProxy | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  /** Page the scroll container was last moved to (see the scroll driver effect). */
  const lastScrolledRef = useRef<number | null>(null);
  const lastScrolledJumpRef = useRef<number | null>(null);
  const onPositionRef = useRef(onPosition);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [mode, setMode] = useState<PdfReadMode>("scroll");
  const [error, setError] = useState<string | null>(null);
  /** Approximate CSS height per page for scroll placeholders (updated after first render). */
  const [pageHeight, setPageHeight] = useState(900);
  /** null = show live page; string = user is editing the jump field */
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  const [appliedJumpToken, setAppliedJumpToken] = useState<number | null>(null);

  // Apply external jumps during render (React-recommended; avoids set-state-in-effect)
  if (jumpTo && jumpTo.token !== appliedJumpToken) {
    setAppliedJumpToken(jumpTo.token);
    setPage(Math.max(1, jumpTo.page));
    setPageDraft(null);
  }

  useEffect(() => {
    onPositionRef.current = onPosition;
  }, [onPosition]);

  useEffect(() => {
    let cancelled = false;
    const task = getDocument({ data: data.slice(0) });
    void task.promise
      .then((doc) => {
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        pdfRef.current = doc;
        setPdf(doc);
        setPageCount(doc.numPages);
        setPage((p) => Math.min(Math.max(1, p), doc.numPages));
      })
      .catch(() => {
        if (!cancelled) {setError("Couldn't open this PDF.");}
      });
    return () => {
      cancelled = true;
      void task.destroy();
      void pdfRef.current?.cleanup();
      pdfRef.current = null;
      setPdf(null);
    };
  }, [data]);

  useEffect(() => {
    onPositionRef.current({ page });
  }, [page]);

  const scrollToPageSlot = useCallback((pageNumber: number) => {
    const run = () => {
      const root = scrollRef.current;
      const target = root?.querySelector(`[data-page-slot="${pageNumber}"]`);
      target?.scrollIntoView({ block: "start" });
    };
    // Double rAF: wait until page slots from this paint are in the DOM
    requestAnimationFrame(() => requestAnimationFrame(run));
  }, []);

  const goToPage = useCallback(
    (raw: number | string) => {
      const n = typeof raw === "number" ? raw : Number.parseInt(String(raw).trim(), 10);
      if (!Number.isFinite(n) || !pageCount) {
        setPageDraft(null);
        return;
      }
      const next = Math.min(Math.max(1, Math.trunc(n)), pageCount);
      setPage(next);
      setPageDraft(null);
      if (mode === "scroll") {
        lastScrolledRef.current = next;
        scrollToPageSlot(next);
      }
    },
    [mode, pageCount, scrollToPageSlot],
  );

  function commitPageDraft() {
    goToPage(pageDraft ?? String(page));
  }

  function onPageKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      commitPageDraft();
      (e.target as HTMLInputElement).blur();
    } else if (e.key === "Escape") {
      setPageDraft(null);
      (e.target as HTMLInputElement).blur();
    }
  }

  function onPageSubmit(e: FormEvent) {
    e.preventDefault();
    commitPageDraft();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Don't hijack keys while the user is typing in the page-number field.
      if (isTypingTarget(e.target)) {return;}

      const direction = pageTurnFor(e.key);
      if (mode === "pages") {
        if (direction === 0) {return;}
        e.preventDefault();
        setPage((p) =>
          direction > 0 ? Math.min(p + 1, pageCount || p) : Math.max(p - 1, 1),
        );
        return;
      }

      // Scroll mode: arrows must move the stage container itself.
      const root = scrollRef.current;
      if (!root) {return;}
      const next = scrollTargetFor(e.key, root);
      if (next === null) {return;}
      e.preventDefault();
      root.scrollTo({ top: next, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, pageCount]);

  // One scroll driver: move the DOM when the page changed for a reason other than
  // scrolling itself (mode switch, saved-page restore, jump, typed page). Scrolling
  // updates lastScrolledRef via onPageVisible, so this never fights the user.
  useEffect(() => {
    if (mode === "pages") {
      lastScrolledRef.current = null;
      return;
    }
    if (!pdf || pageCount < 1) {return;}
    const jumpPending =
      appliedJumpToken !== null && appliedJumpToken !== lastScrolledJumpRef.current;
    if (!jumpPending && lastScrolledRef.current === page) {return;}
    lastScrolledRef.current = page;
    lastScrolledJumpRef.current = appliedJumpToken;
    scrollToPageSlot(page);
  }, [mode, pdf, pageCount, page, appliedJumpToken, scrollToPageSlot]);

  const onPageVisible = useCallback((pageNumber: number) => {
    lastScrolledRef.current = pageNumber;
    setPage(pageNumber);
  }, []);

  // Pages near the viewport (placeholders included) — fixes chrome at p.9 while scroll stuck at top
  const [nearViewport, setNearViewport] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    if (!pdf || mode !== "scroll" || pageCount < 1) {return;}
    const root = scrollRef.current;
    if (!root) {return;}

    const visible = new Set<number>();
    const observer = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const raw = (entry.target as HTMLElement).dataset.pageSlot;
          const n = raw ? Number(raw) : Number.NaN;
          if (!Number.isFinite(n)) {continue;}
          if (entry.isIntersecting) {
            if (!visible.has(n)) {
              visible.add(n);
              changed = true;
            }
          } else if (visible.delete(n)) {
            changed = true;
          }
        }
        if (changed) {setNearViewport(new Set(visible));}
      },
      { root, rootMargin: "200% 0px", threshold: 0 },
    );

    for (const el of root.querySelectorAll("[data-page-slot]")) {
      observer.observe(el);
    }
    return () => observer.disconnect();
  }, [pdf, mode, pageCount, pageHeight, page]);

  // Measure a rendered page to size scroll placeholders
  useEffect(() => {
    if (!pdf || mode !== "scroll") {return;}
    const el = scrollRef.current?.querySelector(".pdf-page") as HTMLElement | null;
    if (el?.offsetHeight) {setPageHeight(el.offsetHeight + 24);}
  }, [pdf, mode, scale, page]);

  if (error) {
    return <p className="p-8 text-center text-destructive">{error}</p>;
  }

  const from = Math.max(1, page - SCROLL_WINDOW);
  const to = Math.min(pageCount, page + SCROLL_WINDOW);

  // Only keep a slice of pages in the DOM; spacers stand in for the rest.
  const renderFrom = Math.max(1, page - SCROLL_WINDOW - 2);
  const renderTo = Math.min(pageCount, page + SCROLL_WINDOW + 2);
  const beforeHeight = (renderFrom - 1) * pageHeight;
  const afterHeight = (pageCount - renderTo) * pageHeight;

  function isMountedPage(n: number): boolean {
    if (n >= from && n <= to) {return true;}
    // Also mount anything near the real scroll viewport (and a small pad)
    for (const v of nearViewport) {
      if (Math.abs(v - n) <= 1) {return true;}
    }
    return false;
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto bg-muted/40">
        {mode === "pages" ? (
          <div className="mx-auto flex min-h-full justify-center p-4 sm:p-6">
            {pdf && pageCount > 0 ? (
              <PdfPageView
                pdf={pdf}
                pageNumber={page}
                scale={scale}
                highlights={highlights}
                bookmarked={bookmarkedPages?.has(page) ?? false}
                onTextSelected={onTextSelected}
              />
            ) : null}
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-[960px] flex-col items-center gap-6 px-4 py-6">
            {beforeHeight > 0 ? (
              <div aria-hidden className="w-full shrink-0" style={{ height: beforeHeight }} />
            ) : null}
            {pdf &&
              Array.from({ length: renderTo - renderFrom + 1 }, (_, i) => renderFrom + i).map((n) => {
                const active = isMountedPage(n);
                return (
                  <div
                    key={n}
                    data-page-slot={n}
                    className="flex w-full justify-center"
                    style={active ? undefined : { height: pageHeight }}
                  >
                    {active ? (
                      <PdfPageView
                        pdf={pdf}
                        pageNumber={n}
                        scale={scale}
                        highlights={highlights}
                        bookmarked={bookmarkedPages?.has(n) ?? false}
                        onTextSelected={onTextSelected}
                        onVisible={onPageVisible}
                      />
                    ) : (
                      <div
                        className="flex w-full max-w-[720px] items-center justify-center rounded-sm bg-card shadow-[0_1px_2px_rgb(0_0_0/0.06)]"
                        style={{ height: pageHeight - 24 }}
                        aria-hidden
                      >
                        <span className="text-sm tabular-nums text-muted-foreground">
                          Page {n}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            {afterHeight > 0 ? (
              <div aria-hidden className="w-full shrink-0" style={{ height: afterHeight }} />
            ) : null}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-background px-3 py-2">
        <div className="flex items-center gap-1">
          {mode === "pages" ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              <ChevronLeft />
            </Button>
          ) : null}
          <form className="flex items-center gap-1" onSubmit={onPageSubmit}>
            <label className="sr-only" htmlFor="pdf-page-jump">
              Go to page
            </label>
            <Input
              id="pdf-page-jump"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={pageDraft ?? String(page)}
              disabled={!pageCount}
              onFocus={() => setPageDraft(String(page))}
              onChange={(e) => setPageDraft(e.target.value.replaceAll(/\D/g, ""))}
              onBlur={commitPageDraft}
              onKeyDown={onPageKeyDown}
              className="h-7 w-12 px-1 text-center text-sm tabular-nums"
              aria-label="Page number"
              title="Type a page number and press Enter"
            />
            <span className="text-sm tabular-nums text-muted-foreground">
              / {pageCount || "…"}
            </span>
          </form>
          {mode === "pages" ? (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Next page"
              disabled={!pageCount || page >= pageCount}
              onClick={() => goToPage(page + 1)}
            >
              <ChevronRight />
            </Button>
          ) : null}
        </div>

        <div className="flex items-center gap-1 rounded-md border p-0.5">
          <Button
            variant="ghost"
            size="sm"
            className={cn("h-7 px-2", mode === "pages" && "bg-secondary")}
            aria-pressed={mode === "pages"}
            onClick={() => setMode("pages")}
            title="One page at a time"
          >
            <BookOpen />
            <span className="hidden sm:inline">Pages</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn("h-7 px-2", mode === "scroll" && "bg-secondary")}
            aria-pressed={mode === "scroll"}
            onClick={() => setMode("scroll")}
            title="Continuous scroll"
          >
            <GalleryVertical />
            <span className="hidden sm:inline">Scroll</span>
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom out"
            onClick={() => setScale((s) => Math.max(0.6, Math.round((s - 0.1) * 10) / 10))}
          >
            <Minus />
          </Button>
          <span className="w-12 text-center text-sm tabular-nums text-muted-foreground">
            {Math.round(scale * 100)}%
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Zoom in"
            onClick={() => setScale((s) => Math.min(2.5, Math.round((s + 0.1) * 10) / 10))}
          >
            <Plus />
          </Button>
        </div>
      </div>
    </div>
  );
}
