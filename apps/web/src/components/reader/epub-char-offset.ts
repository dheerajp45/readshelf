/**
 * In-chapter progress for EPUB (D084 / P009).
 * Server compares spineIndex + charOffset; cfi is for exact restore.
 * Mid-chapter saves must advance charOffset (or at least a newer cfi at the
 * same comparable place) or the server keeps the old continue-here point.
 */

export type EpubLocationStart = {
  index: number;
  cfi: string;
  displayed?: { page: number; total: number };
};

export type ScrollMetrics = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  atEnd?: boolean;
};

/** Server spine char count for one chapter; books without counts fall back to a flat estimate. */
export function chapterLengthAt(spineCounts: Array<number>, spineIndex: number): number {
  const counted = spineCounts[spineIndex];
  return typeof counted === "number" && counted > 0 ? counted : 10_000;
}

/** Steps 3–4 of the shared char-count rule (apps/api extract/text.ts). */
export function normalizeReaderText(text: string): string {
  return text.replaceAll(/\s+/g, " ").trim();
}

export function countReaderChars(text: string): number {
  return Array.from(normalizeReaderText(text)).length;
}

export type EpubContentsForOffset = {
  document?: Document | null;
  /** epub.js Contents.content — usually the chapter body element */
  content?: Element | null;
  range?: (cfi: string, ignoreClass?: string) => Range;
};

/**
 * Character offset from chapter start → current CFI (D084 browser half of P009).
 * Returns null when the DOM/CFI can't be resolved.
 */
export function charOffsetFromContents(args: {
  contents: EpubContentsForOffset | null | undefined;
  cfi: string;
  chapterLen: number;
}): number | null {
  const { contents, cfi, chapterLen } = args;
  if (!contents?.document || !cfi || chapterLen <= 0) {return null;}
  const body = contents.content ?? contents.document.body;
  if (!body || typeof contents.range !== "function") {return null;}

  let range: Range;
  try {
    range = contents.range(cfi);
  } catch {
    return null;
  }
  if (!range) {return null;}

  try {
    const pre = contents.document.createRange();
    pre.selectNodeContents(body);
    pre.setEnd(range.startContainer, range.startOffset);
    return Math.min(chapterLen, countReaderChars(pre.toString()));
  } catch {
    return null;
  }
}

function offsetFromScroll(chapterLen: number, scroll: ScrollMetrics): number | null {
  const maxScroll = scroll.scrollHeight - scroll.clientHeight;
  if (maxScroll > 1) {
    const ratio = Math.min(1, Math.max(0, scroll.scrollTop / maxScroll));
    return Math.min(chapterLen, Math.floor(ratio * chapterLen));
  }
  if (scroll.atEnd) {return chapterLen;}
  return null;
}

function offsetFromDisplayed(
  chapterLen: number,
  displayed: { page: number; total: number } | undefined,
): number | null {
  if (!displayed || displayed.total <= 1 || displayed.page < 1) {return null;}
  const ratio = Math.min(1, Math.max(0, (displayed.page - 1) / displayed.total));
  return Math.min(chapterLen, Math.floor(ratio * chapterLen));
}

/** Map scroll / page-within-section into 0..chapterLen character offset. */
export function charOffsetWithinChapter(args: {
  chapterLen: number;
  location: EpubLocationStart;
  scroll?: ScrollMetrics | null;
  atEnd?: boolean;
  /** Prefer this when CFI→DOM range worked (authoritative for D084). */
  fromCfi?: number | null;
}): number {
  const { chapterLen, location, scroll, atEnd, fromCfi } = args;
  if (chapterLen <= 0) {return 0;}

  const candidates: Array<number> = [];
  if (typeof fromCfi === "number" && fromCfi >= 0) {candidates.push(Math.min(chapterLen, fromCfi));}
  if (scroll) {
    const fromScroll = offsetFromScroll(chapterLen, scroll);
    if (fromScroll !== null) {candidates.push(fromScroll);}
  }
  const fromDisplayed = offsetFromDisplayed(chapterLen, location.displayed);
  if (fromDisplayed !== null) {candidates.push(fromDisplayed);}

  if (candidates.length > 0) {return Math.max(...candidates);}
  if (atEnd) {return chapterLen;}
  return 0;
}

function maxScroll(m: ScrollMetrics): number {
  return m.scrollHeight - m.clientHeight;
}

/** scrolled-doc scrolls `.epub-container`, not the iframe window (epub.js DefaultViewManager). */
export function readScrollMetrics(
  target: Window | Element | null | undefined,
): ScrollMetrics | null {
  if (!target) {return null;}

  if (typeof Window !== "undefined" && target instanceof Window) {
    const doc = target.document;
    const el = doc.scrollingElement ?? doc.documentElement;
    if (!el) {return null;}
    return {
      scrollTop: target.scrollY || el.scrollTop || 0,
      scrollHeight: el.scrollHeight || 0,
      clientHeight: target.innerHeight || el.clientHeight || 0,
    };
  }

  if (target instanceof Element) {
    return {
      scrollTop: (target as HTMLElement).scrollTop || 0,
      scrollHeight: (target as HTMLElement).scrollHeight || 0,
      clientHeight: (target as HTMLElement).clientHeight || 0,
    };
  }

  return null;
}

/**
 * Publisher HTML often scrolls an inner div (overflow:auto) inside the iframe
 * while epub.js's stage stays at scrollTop 0 — find that real scroller.
 */
export function findScrollableElement(
  root: Document | Element | null | undefined,
): HTMLElement | null {
  if (!root) {return null;}
  const doc = root instanceof Document ? root : root.ownerDocument;
  const scope: Element = root instanceof Document ? root.documentElement : root;
  const nodes: Array<Element> = [scope];
  if (doc?.body && doc.body !== scope) {nodes.push(doc.body);}
  try {
    nodes.push(...Array.from(scope.querySelectorAll("*")));
  } catch {
    // ignore
  }

  let best: HTMLElement | null = null;
  let bestRange = 0;
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) {continue;}
    const range = node.scrollHeight - node.clientHeight;
    if (range <= bestRange + 1) {continue;}
    let overflowY: string;
    try {
      overflowY = getComputedStyle(node).overflowY;
    } catch {
      overflowY = (node.style?.overflowY as string) || "";
    }
    if (overflowY !== "auto" && overflowY !== "scroll" && overflowY !== "overlay") {continue;}
    best = node;
    bestRange = range;
  }
  return best;
}

/**
 * Prefer the scroll owner with the largest range (stage, inner iframe scroller, window).
 */
export function readEpubScrollMetrics(
  host: HTMLElement | null | undefined,
  iframeWindow?: Window | null,
  managerContainer?: HTMLElement | null,
  /** Already-resolved scroll owner for this chapter (skips a full DOM scan). */
  knownInnerScroller?: HTMLElement | null,
): ScrollMetrics | null {
  const candidates: Array<ScrollMetrics> = [];

  const fromManager = readScrollMetrics(managerContainer ?? null);
  if (fromManager) {candidates.push(fromManager);}

  const container = host?.querySelector(".epub-container") as HTMLElement | null;
  if (container && container !== managerContainer) {
    const fromContainer = readScrollMetrics(container);
    if (fromContainer) {candidates.push(fromContainer);}
  }

  const doc = iframeWindow?.document;
  const inner =
    knownInnerScroller === undefined ? findScrollableElement(doc) : knownInnerScroller;
  if (inner) {
    const fromInner = readScrollMetrics(inner);
    if (fromInner) {candidates.push(fromInner);}
  }

  const fromIframe = readScrollMetrics(iframeWindow ?? null);
  if (fromIframe) {candidates.push(fromIframe);}

  if (candidates.length === 0) {return null;}

  return candidates.reduce((best, cur) => {
    const bestRange = maxScroll(best);
    const curRange = maxScroll(cur);
    if (curRange > bestRange + 1) {return cur;}
    if (Math.abs(curRange - bestRange) <= 1 && cur.scrollTop > best.scrollTop) {return cur;}
    return best;
  });
}

/** After spine-only restore, scroll the stage to an approximate charOffset. */
export function scrollRatioForCharOffset(charOffset: number, chapterLen: number): number {
  if (chapterLen <= 0) {return 0;}
  return Math.min(1, Math.max(0, charOffset / chapterLen));
}
