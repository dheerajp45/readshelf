import type { PdfHighlightRect } from "@/lib/highlight-colors";

const SWIPE_MIN_DISTANCE = 48;
const SWIPE_MAX_MS = 800;
/** Sideways movement must clearly beat vertical movement. */
const SWIPE_DOMINANCE = 1.5;

/** Page turn for a finished one-finger drag: 1 = next, -1 = previous, 0 = not a swipe. */
export function swipeTurn(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (
    ms > SWIPE_MAX_MS ||
    Math.abs(dx) < SWIPE_MIN_DISTANCE ||
    Math.abs(dx) < Math.abs(dy) * SWIPE_DOMINANCE
  ) {
    return 0;
  }
  return dx < 0 ? 1 : -1;
}

type HighlightShape = { id: string; position: { rects?: Array<PdfHighlightRect> } };

/**
 * Topmost highlight under a point. `x`, `y` and the rects are fractions of the page;
 * `slopX` and `slopY` widen the target for fingers.
 */
export function highlightAt(
  highlights: ReadonlyArray<HighlightShape>,
  x: number,
  y: number,
  slopX = 0,
  slopY = 0,
): { id: string; rect: PdfHighlightRect } | null {
  for (const highlight of highlights.toReversed()) {
    const rect = highlight.position.rects?.find(
      (r) =>
        x >= r.x - slopX && x <= r.x + r.w + slopX && y >= r.y - slopY && y <= r.y + r.h + slopY,
    );
    if (rect) {
      return { id: highlight.id, rect };
    }
  }
  return null;
}
