/** Keys that scroll or turn pages in a reader, shared by the PDF and EPUB readers. */

export type ScrollMetrics = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
};

const LINE_STEP = 80;
const MIN_PAGE_STEP = 120;

/**
 * Target `scrollTop` for a scroll key, or null when the key is not a scroll key.
 * Page-sized steps leave a small overlap so the reader keeps a line of context.
 */
export function scrollTargetFor(key: string, metrics: ScrollMetrics): number | null {
  const { scrollTop, scrollHeight, clientHeight } = metrics;
  const pageStep = Math.max(MIN_PAGE_STEP, (clientHeight || 600) - 60);

  switch (key) {
    case "ArrowDown":
      return scrollTop + LINE_STEP;
    case "ArrowUp":
      return scrollTop - LINE_STEP;
    case " ":
    case "PageDown":
      return scrollTop + pageStep;
    case "PageUp":
      return scrollTop - pageStep;
    case "Home":
      return 0;
    case "End":
      return scrollHeight;
    default:
      return null;
  }
}

/** Page-turn direction for the paged modes, or 0 for other keys. */
export function pageTurnFor(key: string): -1 | 0 | 1 {
  if (key === "ArrowRight" || key === "PageDown") {return 1;}
  if (key === "ArrowLeft" || key === "PageUp") {return -1;}
  return 0;
}

/** Typing in a field must not be hijacked by reader navigation. */
export function isTypingTarget(target: unknown): boolean {
  if (!target || typeof target !== "object") {return false;}
  const el = target as { tagName?: unknown; isContentEditable?: unknown };
  const tag = typeof el.tagName === "string" ? el.tagName : "";
  return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable === true;
}
