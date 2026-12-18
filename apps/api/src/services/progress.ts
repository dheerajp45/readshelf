/**
 * Progress positions and forward-only rules (D017, D050, D084).
 * Pure helpers — unit-tested; routes call these before writing.
 */

export type PdfPosition = { page: number };
export type EpubPosition = { spineIndex: number; charOffset: number; cfi?: string };
export type ProgressPosition = PdfPosition | EpubPosition;

export function isPdfPosition(p: ProgressPosition): p is PdfPosition {
  return "page" in p;
}

export function isEpubPosition(p: ProgressPosition): p is EpubPosition {
  return "spineIndex" in p;
}

/** Compare two positions of the same format. Negative = a behind b; 0 = equal; positive = a ahead. */
export function comparePositions(a: ProgressPosition, b: ProgressPosition): number {
  if (isPdfPosition(a) && isPdfPosition(b)) {return a.page - b.page;}
  if (isEpubPosition(a) && isEpubPosition(b)) {
    if (a.spineIndex !== b.spineIndex) {return a.spineIndex - b.spineIndex;}
    return a.charOffset - b.charOffset;
  }
  throw new Error("Cannot compare PDF and EPUB positions.");
}

export function isForwardOf(candidate: ProgressPosition, reference: ProgressPosition): boolean {
  return comparePositions(candidate, reference) > 0;
}

/** Max of two same-format positions. */
export function maxPosition(a: ProgressPosition, b: ProgressPosition): ProgressPosition {
  return comparePositions(a, b) >= 0 ? a : b;
}

/**
 * Percent from furthest (0–100), rounded to one decimal.
 * PDF: page / totalPages. EPUB: chars before spine + offset / totalChars.
 */
export function percentFromFurthest(args: {
  furthest: ProgressPosition;
  totalPages: number | null;
  spineCharCounts: Array<number>;
  totalChars: number | null;
}): number {
  const { furthest, totalPages, spineCharCounts, totalChars } = args;
  if (isPdfPosition(furthest)) {
    if (!totalPages || totalPages < 1) {return 0;}
    const page = Math.min(Math.max(furthest.page, 0), totalPages);
    return round1((page / totalPages) * 100);
  }
  if (!totalChars || totalChars < 1) {return 0;}
  let before = 0;
  for (let i = 0; i < furthest.spineIndex && i < spineCharCounts.length; i++) {
    before += spineCharCounts[i] ?? 0;
  }
  const chapterLen = spineCharCounts[furthest.spineIndex] ?? 0;
  const offset = Math.min(Math.max(furthest.charOffset, 0), chapterLen);
  const chars = Math.min(before + offset, totalChars);
  return round1((chars / totalChars) * 100);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Decide next current + furthest for a write (D050, D102, D108). */
export function applyProgressWrite(args: {
  incoming: ProgressPosition;
  intentional: boolean;
  existingCurrent: ProgressPosition | null;
  existingFurthest: ProgressPosition | null;
  /** When false (Skim auto-save), furthest stays put. Intentional Save follows the saved place. */
  raiseFurthest?: boolean;
  /**
   * Internal continue-here restores (e.g. leaving Skim) keep the high-water mark.
   * Ignored for auto-saves; only meaningful with intentional=true.
   */
  preserveFurthest?: boolean;
}): { current: ProgressPosition; furthest: ProgressPosition; skippedCurrent: boolean } {
  const { incoming, intentional, existingCurrent, existingFurthest } = args;

  let furthest: ProgressPosition;
  if (intentional) {
    // An explicit Save declares the place: continue-here and furthest (library %)
    // both follow it, including backward (D108).
    furthest =
      args.preserveFurthest && existingFurthest
        ? maxPosition(existingFurthest, incoming)
        : incoming;
  } else if (args.raiseFurthest ?? true) {
    furthest = maxPosition(existingFurthest ?? incoming, incoming);
  } else if (existingFurthest) {
    furthest = existingFurthest;
  } else {
    // First write ever while skimming: seed furthest at the start position, not the skim tip
    furthest = existingCurrent ?? incoming;
  }

  if (intentional || !existingCurrent) {
    return { current: incoming, furthest, skippedCurrent: false };
  }

  if (isForwardOf(incoming, existingCurrent)) {
    return { current: incoming, furthest, skippedCurrent: false };
  }

  // Auto-save behind or at current: keep current; furthest only if raiseFurthest.
  // Do NOT refresh CFI on equal spine+offset — open-time relocated at chapter top
  // would clobber a mid-chapter CFI and make reload snap backward.
  return { current: existingCurrent, furthest, skippedCurrent: true };
}
