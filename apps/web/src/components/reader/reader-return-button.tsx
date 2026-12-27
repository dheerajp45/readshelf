"use client";

import { useSyncExternalStore } from "react";
import { CornerUpLeft, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPlaceLabel, isPdfPosition } from "@/lib/progress";
import type { ProgressPosition } from "@/lib/progress";
import { percentAt } from "./reader-place";
import type { ReaderBook } from "./reader-place";
import { useReaderPlace } from "./reader-place-store";
import type { ReaderPlace, ReaderPlaceStore } from "./reader-place-store";
import type { ReturnPlace, ReturnPoint } from "./reader-return-point";

/** "page 112", the chapter's name, or a % when the old place is in the chapter on screen. */
function returnLabel(
  book: ReaderBook,
  from: ReturnPlace,
  now: ReaderPlace,
  spineLabels: Readonly<Record<number, string>>,
): string {
  if (isPdfPosition(from.position)) {
    return `page ${from.position.page}`;
  }
  // A book that was only just opened may not have reported its chapter's name yet.
  const chapterOf = ({ position, chapterLabel }: Pick<ReaderPlace, "position" | "chapterLabel">) =>
    chapterLabel ?? formatPlaceLabel(position, spineLabels);
  const chapter = chapterOf(from);
  return chapter !== chapterOf(now) ? chapter : `${Math.round(percentAt(book, from.position))}%`;
}

/** Buttons disappear when pressed, so keyboard focus goes to the book instead of nowhere. */
function focusBook() {
  document.getElementById("reading-stage")?.focus({ preventScroll: true });
}

/** The way back after a big jump (D126). */
export function ReaderReturnButton({
  book,
  place,
  spineLabels,
  point,
  onBack,
  onStay,
}: {
  book: ReaderBook;
  place: ReaderPlaceStore;
  spineLabels: Readonly<Record<number, string>>;
  point: ReturnPoint;
  onBack: (position: ProgressPosition) => void;
  /** Closed: the place on screen counts as reading again. */
  onStay: (position: ProgressPosition) => void;
}) {
  const from = useSyncExternalStore(point.subscribe, point.getShown, point.getShown);
  const now = useReaderPlace(place);
  const label = from ? returnLabel(book, from, now, spineLabels) : null;

  return (
    // Always in the page, so screen readers hear the button arrive.
    <div role="status" className="reader-return-slot">
      {label ? (
        <div className="reader-return">
          <Button
            type="button"
            variant="ghost"
            className="reader-return-back"
            onClick={() => {
              const position = point.goBack();
              if (position) {
                onBack(position);
              }
              focusBook();
            }}
          >
            <CornerUpLeft />
            <span className="truncate">Back to {label}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="reader-return-close"
            aria-label="Stay here"
            title="Stay here"
            onClick={() => {
              point.clear();
              const { position } = place.get();
              if (position) {
                onStay(position);
              }
              focusBook();
            }}
          >
            <X />
          </Button>
        </div>
      ) : null}
    </div>
  );
}
