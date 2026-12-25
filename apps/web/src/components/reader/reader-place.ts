import type { Book } from "@/lib/api";
import { formatProgressLabel, isPdfPosition, percentFromPosition } from "@/lib/progress";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";
import type { ReaderPlace } from "./reader-place-store";

export type ReaderBook = Book & { spineCharCounts?: Array<number> };

function percentAt(book: ReaderBook, position: ProgressPosition): number {
  return percentFromPosition({
    position,
    totalPages: book.totalPages,
    spineCharCounts: book.spineCharCounts,
    totalChars: book.totalChars,
  });
}

/** What the header and footer say about the live place. */
export function describePlace(
  book: ReaderBook,
  { position, furthest, chapterLabel }: ReaderPlace,
  lastSaved: ProgressPayload | null,
) {
  const savedPercent = lastSaved?.percentComplete ?? 0;
  const percent = position ? percentAt(book, position) : savedPercent;
  const furthestPercent = Math.max(savedPercent, furthest ? percentAt(book, furthest) : 0);
  const chapter =
    chapterLabel ??
    (position && !isPdfPosition(position) ? `Chapter ${position.spineIndex + 1}` : "Reading");
  return {
    percent,
    furthestPercent,
    furthestAhead: furthestPercent > percent + 0.5,
    label:
      book.format === "pdf"
        ? formatProgressLabel({
            format: "pdf",
            position,
            percentComplete: percent,
            totalPages: book.totalPages,
          })
        : `${chapter} · ${Math.round(percent)}%`,
  };
}

export function pageOf(position: ProgressPosition | null): number {
  return position && isPdfPosition(position) ? position.page : 1;
}
