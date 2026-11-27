"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { BookOpen, ChevronLeft, ChevronRight, GalleryVertical, Minus, Plus } from "lucide-react";
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from "pdfjs-dist";
import { PdfPageView } from "@/components/reader/pdf-page-view";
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
  position: { page: number; rects?: PdfHighlightRect[] };
};

type Props = {
  data: ArrayBuffer;
  initialPage: number;
  highlights: PdfHighlight[];
  /** Page numbers that have a bookmark (ribbon marker). */
  bookmarkedPages?: ReadonlySet<number>;
  onPosition: (position: PdfPosition) => void;
  /** External jump (e.g. leave Skim → restore Read point). Token must change each jump. */
  jumpTo?: { page: number; token: number } | null;
  onTextSelected?: (selection: {
    text: string;
    page: number;
    rects: PdfHighlightRect[];
  }) => void;
};

/** How many pages around the current one to keep mounted in scroll mode. */
const SCROLL_WINDOW = 2;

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
  const onPositionRef = useRef(onPosition);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(Math.max(1, initialPage));
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [mode, setMode] = useState<PdfReadMode>("pages");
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
        if (!cancelled) setError("Couldn't open this PDF.");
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
        requestAnimationFrame(() => {
          const root = scrollRef.current;
          const target = root?.querySelector(`[data-page-slot="${next}"]`);
          target?.scrollIntoView({ block: "start" });
        });
      }
    },
    [mode, pageCount],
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
    if (mode !== "pages") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        setPage((p) => Math.min(p + 1, pageCount || p));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setPage((p) => Math.max(p - 1, 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode, pageCount]);

  // When switching to scroll, jump to the current page slot
  useEffect(() => {
    if (mode !== "scroll") return;
    const root = scrollRef.current;
    if (!root) return;
    const target = root.querySelector(`[data-page-slot="${page}"]`);
    target?.scrollIntoView({ block: "start" });
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps -- only on mode change

  // Scroll DOM only after an external jump (page already updated during render)
  useEffect(() => {
    if (!jumpTo || mode !== "scroll") return;
    const next = Math.max(1, jumpTo.page);
    requestAnimationFrame(() => {
      const root = scrollRef.current;
      const target = root?.querySelector(`[data-page-slot="${next}"]`);
      target?.scrollIntoView({ block: "start" });
    });
  }, [jumpTo?.token, mode]); // eslint-disable-line react-hooks/exhaustive-deps -- token is the jump signal

  const onPageVisible = useCallback((pageNumber: number) => {
    setPage(pageNumber);
  }, []);

  // Measure a rendered page to size scroll placeholders
  useEffect(() => {
    if (!pdf || mode !== "scroll") return;
    const el = scrollRef.current?.querySelector(".pdf-page") as HTMLElement | null;
    if (el?.offsetHeight) setPageHeight(el.offsetHeight + 24);
  }, [pdf, mode, scale, page]);

  if (error) {
    return <p className="p-8 text-center text-destructive">{error}</p>;
  }

  const from = Math.max(1, page - SCROLL_WINDOW);
  const to = Math.min(pageCount, page + SCROLL_WINDOW);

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
            {pdf &&
              Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => {
                const active = n >= from && n <= to;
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
                        className="w-full max-w-[720px] rounded-sm border border-dashed bg-card/50"
                        style={{ height: pageHeight - 24 }}
                        aria-hidden
                      />
                    )}
                  </div>
                );
              })}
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
              onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, ""))}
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
