/**
 * Helpers for a reliable first paint with epub.js (blank-host / bad-CFI races).
 */
import type { Book, Rendition } from "epubjs";
import type { EpubPosition } from "@/lib/progress";
import { chapterLengthAt, chapterTextIndex, scaleOffset } from "@/components/reader/epub-char-offset";
import { getManagerContainer, getRenditionContents } from "@/components/reader/epub-rendition";

/** Flex layouts often report a tiny height for one frame — treat that as “not ready”. */
export function isUsableReaderSize(size: { width: number; height: number }): boolean {
  return size.width >= 80 && size.height >= 120;
}

export async function waitForElementSize(
  el: HTMLElement,
  opts: { cancelled: () => boolean; timeoutMs?: number } = { cancelled: () => false },
): Promise<{ width: number; height: number }> {
  const timeoutMs = opts.timeoutMs ?? 4000;

  const measure = () => ({ width: el.clientWidth, height: el.clientHeight });
  const first = measure();
  if (isUsableReaderSize(first)) {return first;}

  return new Promise((resolve) => {
    let settled = false;
    const finish = (size: { width: number; height: number }) => {
      if (settled) {return;}
      settled = true;
      cleanup();
      resolve(size);
    };
    const tick = () => {
      if (opts.cancelled()) {
        finish(measure());
        return;
      }
      const size = measure();
      if (isUsableReaderSize(size)) {finish(size);}
    };

    const ro = new ResizeObserver(tick);
    ro.observe(el);
    const interval = setInterval(tick, 50);
    const timer = setTimeout(() => {
      const size = measure();
      finish({
        width: size.width >= 80 ? size.width : 800,
        height: size.height >= 120 ? size.height : 600,
      });
    }, timeoutMs);

    function cleanup() {
      ro.disconnect();
      clearInterval(interval);
      clearTimeout(timer);
    }

    tick();
  });
}

/** True when epub.js left real chapter DOM in the host (not an empty .epub-container). */
export function hostHasEpubContent(host: HTMLElement): boolean {
  const container = host.querySelector(".epub-container");
  if (!container) {return false;}
  const views = container.querySelectorAll(".epub-view");
  if (views.length === 0) {return false;}
  for (const view of views) {
    const iframe = view.querySelector("iframe") as HTMLIFrameElement | null;
    if (!iframe) {continue;}
    if (iframe.clientHeight < 8 && iframe.offsetHeight < 8) {continue;}
    try {
      const doc = iframe.contentDocument;
      const body = doc?.body;
      if (!body) {continue;}
      if ((body.innerText?.trim().length ?? 0) > 0) {return true;}
      if (body.querySelector("img, svg, canvas, video, p, div, span, h1, h2, h3")) {return true;}
    } catch {
      // opaque iframe still counts as a mounted view
      return true;
    }
  }
  return false;
}

/**
 * Try saved CFI, then spine href, then start of book.
 * Bad CFIs often resolve to an empty continuous view instead of throwing.
 */
export async function displayEpubWithFallback(args: {
  display: (target?: string) => Promise<unknown>;
  /** Return false if the view looks empty after a display attempt. */
  hasContent?: () => boolean;
  resolveSpineHref: (spineIndex: number) => string | undefined;
  cfi?: string | null;
  spineIndex?: number;
}): Promise<"cfi" | "spine" | "start"> {
  const { display, hasContent, resolveSpineHref, cfi, spineIndex } = args;

  const ok = () => (hasContent ? hasContent() : true);

  if (cfi) {
    try {
      await display(cfi);
      if (ok()) {return "cfi";}
    } catch {
      // fall through
    }
  }

  if (typeof spineIndex === "number") {
    try {
      const href = resolveSpineHref(spineIndex);
      await display(href);
      if (ok()) {return "spine";}
    } catch {
      // fall through
    }
  }

  await display();
  return "start";
}

/** Wait for iframe expand / layout so scrollHeight is real before restore scroll. */
export async function waitForEpubLayout(opts?: {
  cancelled?: () => boolean;
  attempts?: number;
  delayMs?: number;
}): Promise<void> {
  const attempts = opts?.attempts ?? 6;
  const delayMs = opts?.delayMs ?? 40;
  for (let i = 0; i < attempts; i++) {
    if (opts?.cancelled?.()) {return;}
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        resolve();
      });
    });
    await new Promise<void>((resolve) => {
      setTimeout(resolve, delayMs);
    });
  }
}

/** Keep the restored line a little below the edge, so it stays the first line on screen. */
const LINE_GAP = 4;

function contentsOf(rendition: Rendition, spineIndex: number) {
  return getRenditionContents(rendition).find((item) => item.sectionIndex === spineIndex);
}

/**
 * Put the reader back where it was. A CFI names the exact passage; without one, the character
 * offset is looked up in the chapter's text. Returns the CFI that ended up on screen, if any.
 */
export async function restoreEpubPosition(args: {
  rendition: Rendition;
  book: Book;
  host: HTMLElement;
  initial: EpubPosition | null;
  resumeCfi: string | null;
  spineCharCounts: Array<number>;
  cancelled: () => boolean;
}): Promise<string | null> {
  const { rendition, book, host, initial, resumeCfi, spineCharCounts, cancelled } = args;

  const shown = await displayEpubWithFallback({
    display: (target) => rendition.display(target),
    hasContent: () => hostHasEpubContent(host),
    resolveSpineHref: (spineIndex) => book.spine.get(spineIndex)?.href ?? undefined,
    cfi: resumeCfi,
    spineIndex: initial?.spineIndex,
  });

  if (cancelled()) {return null;}

  // Do NOT resize here — that clears views before location sticks (epub.js #1384).
  if (!hostHasEpubContent(host)) {
    await rendition.display();
  }
  await waitForEpubLayout({ cancelled });
  if (cancelled() || shown === "start" || !initial) {return null;}

  const contents = contentsOf(rendition, initial.spineIndex);
  const body = contents?.content ?? contents?.document?.body;
  const chapterLen = chapterLengthAt(spineCharCounts, initial.spineIndex);
  let cfi = shown === "cfi" ? resumeCfi : null;
  if (!cfi && contents?.document && body && initial.charOffset > 0) {
    const index = chapterTextIndex(body);
    const point = index.pointAt(scaleOffset(initial.charOffset, chapterLen, index.total));
    if (point) {
      const range = contents.document.createRange();
      range.setStart(point.node, point.offset);
      range.setEnd(point.node, point.offset + 1);
      cfi = contents.cfiFromRange?.(range) ?? null;
    }
  }
  if (!cfi) {return null;}

  try {
    await rendition.display(cfi);
  } catch {
    // keep whatever is on screen
  }
  await scrollToCfi({ rendition, spineIndex: initial.spineIndex, cfi, cancelled });
  // epub.js reports the move a few frames late; it must not replace the restored place.
  await waitForEpubLayout({ cancelled, attempts: 3 });
  return cfi;
}

/** Scroll mode only: fonts and pictures move the passage for a moment, so follow it. */
async function scrollToCfi(args: {
  rendition: Rendition;
  spineIndex: number;
  cfi: string;
  cancelled: () => boolean;
}): Promise<void> {
  const { rendition, spineIndex, cfi, cancelled } = args;
  let last = -1;
  for (let i = 0; i < 6 && !cancelled(); i++) {
    const container = getManagerContainer(rendition);
    const range = contentsOf(rendition, spineIndex)?.range?.(cfi);
    if (!container || !range || container.scrollHeight - container.clientHeight <= 1) {return;}
    const { startContainer, startOffset } = range;
    if (range.collapsed && startOffset < (startContainer.nodeValue?.length ?? 0)) {
      range.setEnd(startContainer, startOffset + 1); // WebKit gives collapsed ranges no box
    }
    const rect =
      range.getClientRects()[0] ?? startContainer.parentElement?.getBoundingClientRect();
    if (!rect) {return;}
    const top = Math.max(0, Math.floor(rect.top) - LINE_GAP);
    container.scrollTop = top;
    if (Math.abs(top - last) <= 1) {return;}
    last = top;
    await waitForEpubLayout({ cancelled, attempts: 1 });
  }
}
