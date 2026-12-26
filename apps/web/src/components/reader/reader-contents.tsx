"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { LayoutGrid, List, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { pdfSpreadPages } from "./page-layout";
import type { PageLayout } from "./page-layout";
import type {
  ReaderApi,
  ReaderOutlineItem,
  ReaderSearchHit,
  ReaderSearchResult,
} from "./reader-contract";
import type { PdfEngine } from "./reader-engine";
import { currentOutlineId, pageOf, printedPage } from "./reader-place";
import type { ReaderBook } from "./reader-place";
import { useReaderPlace } from "./reader-place-store";
import type { ReaderPlaceStore } from "./reader-place-store";

/** PDF Contents views: the document outline or the page thumbnail grid. */
export type ContentsView = "outline" | "pages";

/** Debounced in-book search; results replace the contents list while a query exists. */
function useReaderSearch(readerApi: RefObject<ReaderApi | null>) {
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<ReaderSearchResult | null>(null);
  const [searching, setSearching] = useState(false);

  const change = useCallback((value: string) => {
    setQuery(value);
    setResult(null);
    setSearching(value.trim().length >= 2);
  }, []);

  useEffect(() => {
    const text = query.trim();
    const reader = readerApi.current;
    if (text.length < 2 || !reader) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void reader
        .search(text, controller.signal)
        .catch(() => ({ hits: [], note: "Search couldn't run right now. Try again." }))
        .then((found) => {
          if (!controller.signal.aborted) {
            setResult(found);
            setSearching(false);
          }
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, readerApi]);

  return { query, result, searching, change };
}

type ContentsProps = {
  book: ReaderBook;
  engine: PdfEngine | null;
  outline: Array<ReaderOutlineItem>;
  pageCount: number;
  pageLayout: PageLayout;
  place: ReaderPlaceStore;
  pdfDoc: PDFDocumentProxy | null;
  /** Printed page numbers, when the PDF has them. */
  pageLabels: ReadonlyArray<string> | null;
  ready: boolean;
  /** Chosen PDF view; null follows the default (outline when the PDF has one). */
  view: ContentsView | null;
  onViewChange: (view: ContentsView) => void;
  readerApi: RefObject<ReaderApi | null>;
  /** After a jump; the phone sheet closes so the page is visible. */
  onJumped: () => void;
};

function OutlinePage({ page, printed }: { page: number; printed: string | null }) {
  return (
    <span className="reader-outline-page font-mono">
      p. {page}
      {printed ? (
        <span className="reader-outline-printed">
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, printed page </span>
          {printed}
        </span>
      ) : null}
    </span>
  );
}

/** Docked beside the book on wide screens, a bottom sheet on phones. */
export function ReaderContents({
  open,
  docked,
  onClose,
  readerTheme,
  ...props
}: ContentsProps & {
  open: boolean;
  docked: boolean;
  onClose: () => void;
  readerTheme: "light" | "dark";
}) {
  const subtitle = props.book.format === "pdf" ? "Pages and document outline" : "Chapters and search";
  if (docked) {
    if (!open) {
      return null;
    }
    return (
      <aside
        className="reader-contents-dock bg-r5-surface border-r5-border flex h-full w-[320px] shrink-0 flex-col border-r"
        aria-label="Contents and search"
      >
        <div className="reader-panel-head">
          <div>
            <h2 className="font-sans text-[15px] font-semibold text-r5-fg">Contents</h2>
            <p className="text-r5-fg-muted mt-0.5 text-[12px]">{subtitle}</p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Close contents" onClick={onClose}>
            <X />
          </Button>
        </div>
        <ContentsPanel {...props} />
      </aside>
    );
  }
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="bottom"
        className="reader-sheet flex max-h-[85dvh] w-full flex-col gap-0"
        data-reader-theme={readerTheme}
      >
        <SheetHeader className="reader-panel-head">
          <SheetTitle className="font-sans text-[15px] font-semibold text-r5-fg">Contents</SheetTitle>
          <SheetDescription className="text-r5-fg-muted text-[12.5px]">{subtitle}</SheetDescription>
        </SheetHeader>
        <ContentsPanel {...props} />
      </SheetContent>
    </Sheet>
  );
}

function ContentsPanel({
  book,
  engine,
  outline,
  pageCount,
  pageLayout,
  place,
  pdfDoc,
  pageLabels,
  ready,
  view: chosenView,
  onViewChange,
  readerApi,
  onJumped,
}: ContentsProps) {
  const currentPage = pageOf(useReaderPlace(place).position);
  const visiblePages = pdfSpreadPages(currentPage, pageCount, pageLayout);
  const { query: searchQuery, result: searchResult, searching, change } = useReaderSearch(readerApi);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const view = chosenView ?? (outline.length > 0 ? "outline" : "pages");
  const currentChapter = currentOutlineId(outline, currentPage);
  const currentChapterRef = useRef<HTMLButtonElement>(null);
  const PdfThumbnailGrid = engine?.PdfThumbnailGrid;

  useEffect(() => {
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, []);

  const onJumpOutline = (item: ReaderOutlineItem) => {
    readerApi.current?.goToOutline?.(item);
    onJumped();
  };
  const onJumpHit = (hit: ReaderSearchHit) => {
    readerApi.current?.jumpToHit(hit);
    onJumped();
  };

  const query = searchQuery.trim();
  const showingSearch = query.length >= 2;
  const outlineShown = view === "outline" && !showingSearch;
  // Open at the chapter you're reading, not at the start of the list.
  useEffect(() => {
    if (outlineShown) {
      currentChapterRef.current?.scrollIntoView({ block: "center" });
    }
    // Only when the list appears; following every page turn would pull the list from under you.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outlineShown, outline.length > 0]);
  const showTabs = book.format === "pdf" && !showingSearch;
  const jumpToPage = (page: number) =>
    onJumpOutline({ id: `page-${page}`, label: `Page ${page}`, depth: 0, page });

  return (
    <>
      <div className="reader-search-wrap">
        <label className="sr-only" htmlFor="reader-search">
          Search inside the book
        </label>
        <div className="reader-search-row">
          <Search aria-hidden="true" />
          <input
            id="reader-search"
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            placeholder={book.format === "pdf" ? "Search pages…" : "Search in book…"}
            onChange={(event) => change(event.target.value)}
            autoComplete="off"
          />
          {searchQuery ? (
            <button
              type="button"
              className="reader-search-clear"
              aria-label="Clear search"
              onClick={() => change("")}
            >
              <X />
            </button>
          ) : null}
        </div>
      </div>

      {showTabs ? <ContentsTabs view={view} onViewChange={onViewChange} /> : null}

      {showTabs && view === "pages" ? (
        PdfThumbnailGrid && pdfDoc && pageCount > 0 ? (
          <PdfThumbnailGrid
            id="contents-panel-pages"
            labelledBy="contents-tab-pages"
            pdf={pdfDoc}
            pageCount={pageCount}
            currentPage={currentPage}
            visiblePages={visiblePages}
            ready={ready}
            onSelect={jumpToPage}
          />
        ) : (
          <div
            className="reader-panel-body"
            role="tabpanel"
            id="contents-panel-pages"
            aria-labelledby="contents-tab-pages"
            aria-busy="true"
          >
            <p className="reader-search-status">Opening pages…</p>
          </div>
        )
      ) : (
        <div
          className="reader-panel-body"
          {...(showTabs
            ? {
                role: "tabpanel",
                id: "contents-panel-outline",
                "aria-labelledby": "contents-tab-outline",
              }
            : {})}
        >
          {showingSearch ? (
            <div className="reader-search-results" aria-live="polite">
              <p className="reader-search-status">
                {searching
                  ? "Searching…"
                  : searchResult
                    ? searchResult.hits.length === 0
                      ? `No matches for “${query}”`
                      : `${searchResult.hits.length} match${
                          searchResult.hits.length === 1 ? "" : "es"
                        }`
                    : "Searching…"}
              </p>
              {searchResult?.note ? (
                <p className="reader-search-note">{searchResult.note}</p>
              ) : null}
              <ul>
                {(searchResult?.hits ?? []).map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      className="reader-search-hit"
                      onClick={() => onJumpHit(hit)}
                    >
                      <span className="reader-search-hit-label font-mono">{hit.label}</span>
                      <span className="reader-search-hit-excerpt">{hit.excerpt}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : outline.length > 0 ? (
            <nav aria-label="Book contents">
              <ul className="reader-outline">
                {outline.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={cn(
                        "reader-outline-item",
                        item.id === currentChapter && "is-current",
                      )}
                      ref={item.id === currentChapter ? currentChapterRef : undefined}
                      aria-current={item.id === currentChapter ? "location" : undefined}
                      style={{ paddingLeft: 8 + item.depth * 24 }}
                      onClick={() => onJumpOutline(item)}
                    >
                      <span className="truncate">{item.label}</span>
                      {item.page ? (
                        <OutlinePage page={item.page} printed={printedPage(pageLabels, item.page)} />
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          ) : book.format === "pdf" ? (
            <div className="reader-panel-empty">
              <p className="reader-panel-empty-title">No document outline</p>
              <p className="reader-panel-empty-body">
                This PDF doesn’t include an outline. Use Pages to jump to any page.
              </p>
            </div>
          ) : (
            <div className="reader-panel-empty">
              <p className="reader-panel-empty-title">No chapter list</p>
              <p className="reader-panel-empty-body">
                This book doesn’t include a table of contents. Search still works.
              </p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

const CONTENTS_TABS: Array<{ id: ContentsView; label: string; icon: typeof List }> = [
  { id: "outline", label: "Outline", icon: List },
  { id: "pages", label: "Pages", icon: LayoutGrid },
];

function ContentsTabs({
  view,
  onViewChange,
}: {
  view: ContentsView;
  onViewChange: (view: ContentsView) => void;
}) {
  return (
    <div className="contents-tabs" role="tablist" aria-label="Contents view">
      {CONTENTS_TABS.map(({ id, label, icon: Icon }, index) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`contents-tab-${id}`}
          aria-controls={`contents-panel-${id}`}
          aria-selected={view === id}
          tabIndex={view === id ? 0 : -1}
          className="contents-tab"
          onClick={() => onViewChange(id)}
          onKeyDown={(event) => {
            const last = CONTENTS_TABS.length - 1;
            const next =
              event.key === "ArrowRight"
                ? (index + 1) % CONTENTS_TABS.length
                : event.key === "ArrowLeft"
                  ? (index + last) % CONTENTS_TABS.length
                  : event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? last
                      : null;
            if (next === null) {
              return;
            }
            event.preventDefault();
            onViewChange(CONTENTS_TABS[next].id);
            document.getElementById(`contents-tab-${CONTENTS_TABS[next].id}`)?.focus();
          }}
        >
          <Icon aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
