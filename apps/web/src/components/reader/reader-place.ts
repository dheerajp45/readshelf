import type { Book } from "@/lib/api";
import { formatProgressLabel, isPdfPosition, percentFromPosition } from "@/lib/progress";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";
import type { ReaderPlace } from "./reader-place-store";
import type { ReaderOutlineItem } from "./reader-contract";

export type ReaderBook = Book & { spineCharCounts?: Array<number> };

export function percentAt(book: ReaderBook, position: ProgressPosition): number {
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

/** The printed number for a PDF page, only when it differs from the page's own number. */
export function printedPage(
  labels: ReadonlyArray<string> | null | undefined,
  page: number,
): string | null {
  const label = labels?.[page - 1]?.trim();
  return label && label !== String(page) ? label : null;
}

/** The chapter you're inside: the last outline entry that starts on or before this page. */
export function currentOutlineId(
  outline: ReadonlyArray<ReaderOutlineItem>,
  page: number,
): string | null {
  let best: { id: string; page: number } | null = null;
  for (const item of outline) {
    if (item.page !== undefined && item.page <= page && item.page >= (best?.page ?? 0)) {
      best = { id: item.id, page: item.page };
    }
  }
  return best?.id ?? null;
}
