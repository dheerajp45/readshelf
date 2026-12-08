import type { EpubPosition, ProgressPosition } from "./progress.js";

/**
 * Convert an overall EPUB percent (0–100) into spineIndex + charOffset (D084, D091).
 * Walks spineCharCounts until the cumulative character budget is spent.
 */
export function epubPercentToPosition(percent: number, spineCharCounts: Array<number>, totalChars: number | null): EpubPosition {
  const total = totalChars && totalChars > 0 ? totalChars : spineCharCounts.reduce((a, b) => a + b, 0);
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
      // Exact chapter boundary → next spine start (cleaner for %)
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

export function isBehind(candidate: ProgressPosition, current: ProgressPosition): boolean {
  if ("page" in candidate && "page" in current) {return candidate.page < current.page;}
  if ("spineIndex" in candidate && "spineIndex" in current) {
    if (candidate.spineIndex !== current.spineIndex) {return candidate.spineIndex < current.spineIndex;}
    return candidate.charOffset < current.charOffset;
  }
  return false;
}
