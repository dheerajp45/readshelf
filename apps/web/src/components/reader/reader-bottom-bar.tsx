"use client";

import type { ReactNode } from "react";
import { Bookmark as BookmarkIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSaveState } from "@/hooks/use-progress-saver";
import { pdfSpreadPages } from "./page-layout";
import type { PageLayout } from "./page-layout";
import type { PageDirection } from "./reader-keys";
import { describePlace, pageOf, printedPage } from "./reader-place";
import type { ReaderBook } from "./reader-place";
import { useReaderPlace } from "./reader-place-store";
import type { ReaderPlaceStore } from "./reader-place-store";
import type { PlaceSaveQueue } from "./reader-save-queue";

/** Progress, place and page turns. Follows every move, so it subscribes on its own. */
export function ReaderBottomBar({
  book,
  place,
  queue,
  ready,
  viewControls,
  modeLabel,
  pageCount,
  pageLabels,
  pageLayout,
  turnsChapters,
  direction,
  onTurn,
  bookmarkBusy,
  onBookmark,
}: {
  book: ReaderBook;
  place: ReaderPlaceStore;
  queue: PlaceSaveQueue;
  ready: boolean;
  viewControls: ReactNode;
  modeLabel: string;
  /** PDF only: where Previous and Next stop. */
  pageCount: number;
  /** PDF only: printed page numbers, when the file has them. */
  pageLabels?: ReadonlyArray<string> | null;
  pageLayout: PageLayout;
  /** EPUB scroll mode moves by chapter instead of by page. */
  turnsChapters: boolean;
  direction: PageDirection;
  onTurn: (turn: "next" | "prev") => void;
  bookmarkBusy: boolean;
  onBookmark: () => void;
}) {
  const live = useReaderPlace(place);
  const { lastSaved } = useSaveState(queue);
  const { label, percent, furthestPercent, furthestAhead } = describePlace(book, live, lastSaved);
  const printed = printedPage(pageLabels, pageOf(live.position));
  const unit = turnsChapters ? "chapter" : "page";
  const shown = pdfSpreadPages(pageOf(live.position), pageCount, pageLayout);
  const atEdge = {
    prev: book.format === "pdf" && (shown[0] ?? 1) <= 1,
    next: book.format === "pdf" && (shown.at(-1) ?? 1) >= pageCount,
  };
  // In right-to-left books the left button moves forward.
  const sides = direction === "rtl" ? (["next", "prev"] as const) : (["prev", "next"] as const);

  return (
    <div className="reader-bottom-chrome">
      <div className="reader-viewbar">{viewControls}</div>
      <footer className="reader-footer" aria-label="Reading progress">
        <div className="reader-progress-rails" aria-hidden="true">
          <span className="reader-progress-furthest" style={{ width: `${furthestPercent}%` }} />
          <span className="reader-progress-current" style={{ width: `${percent}%` }} />
        </div>
        <div className="reader-footer-meta">
          <div className="reader-footer-left">
            <span className="reader-footer-place font-mono tabular-nums">
              {label || "Ready to read"}
              {printed ? <span className="reader-printed-page"> · printed {printed}</span> : null}
            </span>
            {furthestAhead ? (
              <span
                className="reader-furthest-pill font-mono tabular-nums"
                title="Furthest point reached in this book"
              >
                <span className="reader-furthest-swatch" aria-hidden="true" />
                Furthest: {Math.round(furthestPercent)}%
              </span>
            ) : null}
            <span className="reader-footer-mode">{modeLabel}</span>
          </div>
          <div className="reader-footer-right">
            {sides.map((turn, index) => (
              <Button
                key={turn}
                variant="ghost"
                size="icon-sm"
                aria-label={`${turn === "next" ? "Next" : "Previous"} ${unit}`}
                disabled={!ready || atEdge[turn]}
                onClick={() => onTurn(turn)}
              >
                {index === 0 ? <ChevronLeft /> : <ChevronRight />}
              </Button>
            ))}
            <span className="reader-footer-divider" aria-hidden="true" />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="reader-footer-bookmark"
              aria-label="Bookmark current location"
              title="Bookmark current location"
              disabled={bookmarkBusy || !live.position}
              onClick={onBookmark}
            >
              <BookmarkIcon />
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
