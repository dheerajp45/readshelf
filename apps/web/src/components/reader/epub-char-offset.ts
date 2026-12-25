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

const SURROGATE_PAIR = /[\uD800-\uDBFF][\uDC00-\uDFFF]/g;

function codePoints(text: string): number {
  return text.length - (text.match(SURROGATE_PAIR)?.length ?? 0);
}

type IndexedText = {
  node: Text;
  /** Characters counted before this node (trailing space not included). */
  before: number;
  /** A space is owed before the next visible character. */
  gap: boolean;
};

/**
 * The server's count, taken from the live chapter. The server turns every tag into a space and
 * drops scripts and styles, so an element boundary counts like white space here too.
 */
export class ChapterTextIndex {
  readonly total: number;
  private readonly entries: Array<IndexedText> = [];

  constructor(body: Node) {
    const doc = body.ownerDocument ?? (body as Document);
    const walker = doc.createTreeWalker(body, 5 /* elements and text */, (node) =>
      /^(?:script|style)$/i.test(node.nodeName) ? 2 /* reject */ : 1,
    );
    let count = 0;
    let gap = false;
    let previous: Node | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType !== 3) {
        continue;
      }
      const text = node as Text;
      if (previous && previous.nextSibling !== text && count > 0) {
        gap = true;
      }
      previous = text;
      this.entries.push({ node: text, before: count, gap });
      ({ count, gap } = ChapterTextIndex.feed(text.data, count, gap));
    }
    this.total = count;
  }

  private static feed(text: string, start: number, owed: boolean): { count: number; gap: boolean } {
    let count = start;
    let gap = owed;
    let last = 0;
    for (const match of text.matchAll(/\S+/g)) {
      if (match.index > last) {
        gap = count > 0;
      }
      if (gap) {
        count += 1;
        gap = false;
      }
      count += codePoints(match[0]);
      last = match.index + match[0].length;
    }
    if (last < text.length && count > 0) {
      gap = true;
    }
    return { count, gap };
  }

  /** Characters before a DOM point. */
  offsetAt(container: Node, offset: number): number {
    const child = container.nodeType === 3 ? container : container.childNodes[offset];
    const FOLLOWING = 4;
    const INSIDE = 16;
    const reached = (node: Node) => {
      if (node === child) {
        return true;
      }
      const relation = (child ?? container).compareDocumentPosition(node);
      return child
        ? (relation & (FOLLOWING | INSIDE)) !== 0
        : (relation & FOLLOWING) !== 0 && (relation & INSIDE) === 0;
    };
    let low = 0;
    let high = this.entries.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      const entry = this.entries[middle];
      if (entry && reached(entry.node)) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    const entry = this.entries[low];
    if (!entry) {
      return this.total;
    }
    return entry.node === container
      ? ChapterTextIndex.feed(entry.node.data.slice(0, offset), entry.before, entry.gap).count
      : entry.before;
  }

  /** The DOM point holding a given character, for places saved without a CFI. */
  pointAt(target: number): { node: Text; offset: number } | null {
    let found: IndexedText | null = null;
    for (const entry of this.entries) {
      if (entry.before > target) {
        break;
      }
      if (/\S/.test(entry.node.data)) {
        found = entry;
      }
    }
    if (!found) {
      return null;
    }
    const { node, before, gap } = found;
    let low = Math.max(0, node.data.search(/\S/));
    let high = Math.max(low, node.data.trimEnd().length - 1);
    while (low < high) {
      const middle = (low + high) >> 1;
      if (ChapterTextIndex.feed(node.data.slice(0, middle + 1), before, gap).count > target) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }
    return { node, offset: low };
  }
}

const indexes = new WeakMap<Node, ChapterTextIndex>();

/** Chapters don't change after they mount, so each is counted once. */
export function chapterTextIndex(body: Node): ChapterTextIndex {
  let index = indexes.get(body);
  if (!index) {
    index = new ChapterTextIndex(body);
    indexes.set(body, index);
  }
  return index;
}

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
  try {
    const range = contents.range(cfi);
    if (!range) {return null;}
    const index = chapterTextIndex(body);
    return scaleOffset(index.offsetAt(range.startContainer, range.startOffset), index.total, chapterLen);
  } catch {
    return null;
  }
}

/** Equal totals leave the offset alone; a damaged chapter still ends at the server's length. */
export function scaleOffset(offset: number, from: number, to: number): number {
  if (from <= 0 || from === to) {return Math.min(to, offset);}
  return Math.min(to, Math.round((offset * to) / from));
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
  /** Authoritative for D084 when the CFI resolved to a DOM range. */
  fromCfi?: number | null;
}): number {
  const { chapterLen, location, scroll, atEnd, fromCfi } = args;
  if (chapterLen <= 0) {return 0;}

  // The last line can't reach the top of the screen, so the end is a place of its own.
  const range = scroll ? maxScroll(scroll) : 0;
  if (range > 1 && scroll ? scroll.scrollTop >= range - 2 : atEnd) {return chapterLen;}
  // Scroll and page ratios are not character counts; use them only without a CFI.
  if (typeof fromCfi === "number" && fromCfi >= 0) {return Math.min(chapterLen, fromCfi);}

  const candidates: Array<number> = [];
  if (scroll) {
    const fromScroll = offsetFromScroll(chapterLen, scroll);
    if (fromScroll !== null) {candidates.push(fromScroll);}
  }
  const fromDisplayed = offsetFromDisplayed(chapterLen, location.displayed);
  if (fromDisplayed !== null) {candidates.push(fromDisplayed);}

  return Math.max(0, ...candidates);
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
