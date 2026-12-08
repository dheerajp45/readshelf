/**
 * Helpers for a reliable first paint with epub.js (blank-host / bad-CFI races).
 */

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

/**
 * scrolled-doc often paints at chapter top even after display(cfi).
 * Force the stage scroll from saved charOffset once layout has height.
 */
export function applyEpubCharOffsetScroll(args: {
  container: HTMLElement | null | undefined;
  charOffset: number;
  chapterLen: number;
}): boolean {
  const { container, charOffset, chapterLen } = args;
  if (!container || chapterLen <= 0 || charOffset <= 0) {return false;}
  const max = container.scrollHeight - container.clientHeight;
  if (max <= 1) {return false;}
  const ratio = Math.min(1, Math.max(0, charOffset / chapterLen));
  container.scrollTop = ratio * max;
  return true;
}
