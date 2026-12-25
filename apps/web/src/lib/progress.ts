/** Shared progress types + helpers (mirrors API shapes from D017). */

export type PdfPosition = { page: number };
export type EpubPosition = { spineIndex: number; charOffset: number; cfi?: string };
export type ProgressPosition = PdfPosition | EpubPosition;

export type ProgressPayload = {
  currentPosition: ProgressPosition;
  furthestPosition: ProgressPosition;
  percentComplete: number;
  updatedAt: string;
  /** Sent by the API; optional because older cached rows don't carry them. */
  lastDeviceId?: string | null;
  syncVersion?: number;
};

export const PROGRESS_DEBOUNCE_MS = 3000;

export type SaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

export function isPdfPosition(p: ProgressPosition): p is PdfPosition {
  return "page" in p;
}

/**
 * Live place-in-book % for the reader chrome (tracks the page you’re on).
 * Library cards still use saved furthest `percentComplete` (D050).
 */
export function percentFromPosition(args: {
  position: ProgressPosition;
  totalPages: number | null;
  spineCharCounts?: Array<number>;
  totalChars?: number | null;
}): number {
  const { position, totalPages, spineCharCounts = [], totalChars = null } = args;
  if (isPdfPosition(position)) {
    if (!totalPages || totalPages < 1) {return 0;}
    const page = Math.min(Math.max(position.page, 0), totalPages);
    return Math.round((page / totalPages) * 1000) / 10;
  }
  if (!totalChars || totalChars < 1) {return 0;}
  let before = 0;
  for (let i = 0; i < position.spineIndex && i < spineCharCounts.length; i++) {
    before += spineCharCounts[i] ?? 0;
  }
  const chapterLen = spineCharCounts[position.spineIndex] ?? 0;
  const offset = Math.min(Math.max(position.charOffset, 0), chapterLen);
  const chars = Math.min(before + offset, totalChars);
  return Math.round((chars / totalChars) * 1000) / 10;
}

/** Human place for a bookmark/note when no custom label (D093). */
export function formatPlaceLabel(
  position: unknown,
  spineLabels?: Readonly<Record<number, string>>,
): string {
  if (position && typeof position === "object") {
    if ("page" in position && typeof (position as { page: unknown }).page === "number") {
      return `Page ${(position as PdfPosition).page}`;
    }
    if (
      "spineIndex" in position &&
      typeof (position as { spineIndex: unknown }).spineIndex === "number"
    ) {
      const index = (position as EpubPosition).spineIndex;
      const name = spineLabels?.[index]?.trim();
      return name ? name : `Chapter ${index + 1}`;
    }
  }
  return "Saved place";
}

export function positionFromUnknown(position: unknown): ProgressPosition | null {
  if (!position || typeof position !== "object") {return null;}
  if ("page" in position && typeof (position as { page: unknown }).page === "number") {
    return { page: (position as PdfPosition).page };
  }
  if (
    "spineIndex" in position &&
    typeof (position as { spineIndex: unknown }).spineIndex === "number"
  ) {
    const p = position as EpubPosition;
    return {
      spineIndex: p.spineIndex,
      charOffset: typeof p.charOffset === "number" ? p.charOffset : 0,
      cfi: typeof p.cfi === "string" ? p.cfi : undefined,
    };
  }
  return null;
}

export function formatProgressLabel(args: {
  format: "pdf" | "epub";
  position: ProgressPosition | null;
  percentComplete: number;
  totalPages: number | null;
}): string {
  const { format, position, percentComplete, totalPages } = args;
  const pct = `${Math.round(percentComplete)}%`;
  if (!position) {return pct;}
  if (format === "pdf" && isPdfPosition(position)) {
    const total = totalPages ? ` / ${totalPages}` : "";
    return `Page ${position.page}${total} · ${pct}`;
  }
  if (!isPdfPosition(position)) {
    return `Chapter ${position.spineIndex + 1} · ${pct}`;
  }
  return pct;
}

/**
 * Overall EPUB % → spineIndex + charOffset. Mirrors the server conversion used by
 * Log reading (apps/api services/epub-position.ts, D084) so the form can tell when a
 * logged place is behind the current one (D091).
 */
export function epubPercentToPosition(
  percent: number,
  spineCharCounts: Array<number>,
  totalChars: number | null,
): EpubPosition {
  const total =
    totalChars && totalChars > 0 ? totalChars : spineCharCounts.reduce((a, b) => a + b, 0);
  if (total < 1 || spineCharCounts.length === 0) {
    return { spineIndex: 0, charOffset: 0 };
  }
  const clamped = Math.min(100, Math.max(0, percent));
  const target = Math.round((clamped / 100) * total);
  let seen = 0;
  for (let i = 0; i < spineCharCounts.length; i++) {
    const len = spineCharCounts[i] ?? 0;
    if (target <= seen + len) {
      const offset = Math.min(Math.max(target - seen, 0), len);
      if (offset === len && i < spineCharCounts.length - 1) {
        return { spineIndex: i + 1, charOffset: 0 };
      }
      return { spineIndex: i, charOffset: offset };
    }
    seen += len;
  }
  const last = spineCharCounts.length - 1;
  return { spineIndex: last, charOffset: spineCharCounts[last] ?? 0 };
}

/** True when `candidate` is strictly behind `current` (same format only). */
export function isPositionBehind(candidate: ProgressPosition, current: ProgressPosition): boolean {
  if (isPdfPosition(candidate) && isPdfPosition(current)) {
    return candidate.page < current.page;
  }
  if (!isPdfPosition(candidate) && !isPdfPosition(current)) {
    if (candidate.spineIndex !== current.spineIndex) {
      return candidate.spineIndex < current.spineIndex;
    }
    return candidate.charOffset < current.charOffset;
  }
  return false;
}

/** Same reading place. The CFI is only a hint, so it never makes two places differ. */
export function samePlace(
  a: ProgressPosition | null | undefined,
  b: ProgressPosition | null | undefined,
): boolean {
  if (!a || !b) {
    return false;
  }
  if (isPdfPosition(a) || isPdfPosition(b)) {
    return isPdfPosition(a) && isPdfPosition(b) && a.page === b.page;
  }
  return a.spineIndex === b.spineIndex && a.charOffset === b.charOffset;
}

/** The place furthest into the book (same format only). */
export function furtherPlace(a: ProgressPosition | null, b: ProgressPosition): ProgressPosition {
  return a && !isPositionBehind(a, b) ? a : b;
}
