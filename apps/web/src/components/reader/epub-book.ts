/**
 * Opens a book with epub.js in a way that always finishes and never trusts the file.
 * Every epub.js internal we replace is replaced here.
 */
import ePub from "epubjs";
import type { Book, Rendition } from "epubjs";
import { EpubAssets, resolveBookPath } from "@/components/reader/epub-assets";
import type { BookZip } from "@/components/reader/epub-assets";
import { internalsOf } from "@/components/reader/epub-rendition";
import { chapterShell, mountChapter, sanitizeChapter } from "@/components/reader/epub-safety";
import type { ChapterContext } from "@/components/reader/epub-safety";
import { safeDestroyEpubBook } from "@/components/reader/epub-theme";

const MISSING_CHAPTER = "<p>This part of the book is missing from the file.</p>";
const BROKEN_CHAPTER = "<p>This part of the book couldn't be shown.</p>";
/** Pictures get this long before the chapter shows without them. */
const IMAGE_WAIT_MS = 2500;

type Section = { index: number; href: string; url: string; output?: string };
type Packaging = {
  navPath?: string;
  ncxPath?: string;
  manifest?: Record<string, { href: string; type: string }>;
  metadata: { direction?: string | null };
};
type BookInternals = {
  archive?: { zip?: BookZip };
  packaging: Packaging;
  spine: { spineItems: Array<Section> };
  resolve: (path: string) => string;
  load: (path: string) => Promise<unknown>;
  loadNavigation: (packaging: Packaging) => Promise<unknown>;
  loaded: { resources: Promise<{ replaceCss: () => Promise<Array<unknown>> }> };
  rendition?: unknown;
};
type View = {
  iframe?: HTMLIFrameElement;
  element: HTMLElement;
  section: Section;
  load: (markup: string) => Promise<unknown>;
  onLoad: (event: unknown, loading: { resolve: (contents: unknown) => void }) => void;
};
type Manager = {
  container: HTMLElement;
  scrollTop: number;
  scrollLeft: number;
  ignore: boolean;
  _onScroll?: () => void;
  addEventListeners: () => void;
  createView: (...args: Array<unknown>) => View;
  currentLocation: () => unknown;
};
type RenditionInternals = {
  manager?: Manager;
  displaying?: { reject: (error: unknown) => void };
};

export type OpenBook = {
  book: Book;
  assets: EpubAssets;
  /** Settles for every file: a readable book resolves, a damaged one rejects. */
  ready: Promise<void>;
  direction: () => "ltr" | "rtl";
  dispose: () => void;
};

const bookPath = (url: string) => resolveBookPath(url, "/")?.path ?? url;

/** Self-closed tags mean something else to the HTML parser. */
function expandSelfClosed(markup: string): string {
  return markup.replaceAll(
    /<(?!(?:area|br|col|embed|hr|img|input|link|meta|source|track|wbr)\b)([a-z][\w:.-]*)((?:\s[^<>]*)?)\/>/gi,
    "<$1$2></$1>",
  );
}

/** Chapters are XHTML, but many books contain chapters that aren't well formed. */
export function parseChapter(text: string): Document {
  const markup = text.codePointAt(0) === 0xfe_ff ? text.slice(1) : text;
  const parser = new DOMParser();
  const strict = parser.parseFromString(markup, "application/xhtml+xml");
  const root = strict.documentElement?.localName;
  if (root === "html" && !strict.querySelector("parsererror")) {
    return strict;
  }
  const loose =
    root === "svg" ? markup.replace(/^[\s\S]*?(?=<svg[\s>])/i, "") : expandSelfClosed(markup);
  return parser.parseFromString(loose, "text/html");
}

export function openEpubBook(data: ArrayBuffer): OpenBook {
  // "none": we resolve files ourselves instead of epub.js's text replacement across the markup.
  const book = ePub({ replacements: "none" });
  const inner = internalsOf<BookInternals>(book);
  const types = new Map<string, string>();
  const assets = new EpubAssets(
    () => inner.archive?.zip,
    (path) => types.get(path),
  );

  inner.load = async (path) => {
    const resolved = inner.resolve(path);
    const text = await assets.text(resolved);
    const isChapter = inner.spine.spineItems.some((section) => section.url === resolved);
    if (text === null) {
      if (isChapter) {
        return parseChapter(MISSING_CHAPTER);
      }
      throw new Error(`Not in the book: ${path}`);
    }
    return isChapter || /\.x?html?$/i.test(resolved)
      ? parseChapter(text)
      : new DOMParser().parseFromString(text.replace(/^\uFEFF/, ""), "text/xml");
  };

  // A book without a usable contents file still opens, with an empty Contents list.
  const loadNavigation = inner.loadNavigation.bind(book);
  inner.loadNavigation = async (packaging) => {
    const tries = [
      packaging,
      { ...packaging, navPath: undefined },
      { ...packaging, navPath: undefined, ncxPath: undefined },
    ];
    let failure: unknown;
    for (const attempt of tries) {
      try {
        return await loadNavigation(attempt);
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  };

  void inner.loaded.resources.then((resources) => {
    resources.replaceCss = () => Promise.resolve([]);
  });

  const open = async () => {
    await book.open(data, "binary");
    for (const item of Object.values(inner.packaging.manifest ?? {})) {
      types.set(bookPath(inner.resolve(item.href) ?? ""), item.type);
    }
    // epub.js pages only "ltr" and "rtl"; EPUB also allows "default".
    const { metadata } = inner.packaging;
    metadata.direction = metadata.direction === "rtl" ? "rtl" : "ltr";
    await book.ready;
  };

  return {
    book,
    assets,
    ready: open(),
    direction: () => (inner.packaging?.metadata.direction === "rtl" ? "rtl" : "ltr"),
    dispose: () => {
      assets.dispose();
      inner.rendition = undefined; // destroyed by its owner
      safeDestroyEpubBook(book);
    },
  };
}

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function fillFrame(view: View, clean: Document): Promise<void> {
  const frame = view.iframe;
  if (!frame) {
    throw new Error("Chapter closed");
  }
  let loaded = false;
  frame.addEventListener(
    "load",
    () => {
      loaded = true;
    },
    { once: true },
  );
  frame.srcdoc = chapterShell(window.location.origin);
  view.element.append(frame);
  while (!loaded) {
    // A resize or a mode switch can remove the frame before it loads.
    if (!frame.isConnected) {
      throw new Error("Chapter closed");
    }
    await pause(4);
  }
  const doc = frame.contentDocument;
  if (!doc?.querySelector('meta[http-equiv="Content-Security-Policy"]')) {
    throw new Error("Chapter frame is not protected");
  }
  mountChapter(clean, doc);
  const deadline = Date.now() + IMAGE_WAIT_MS;
  while (Array.from(doc.images).some((image) => !image.complete) && Date.now() < deadline) {
    if (!frame.isConnected) {
      throw new Error("Chapter closed");
    }
    await pause(20);
  }
}

/**
 * epub.js also adds the body's margins. In right-to-left books WebKit reports the leftover space
 * as a margin, so each measurement made the frame one page wider, without end.
 */
function chapterTextWidth(doc: Document | null | undefined): number {
  const body = doc?.body;
  const view = doc?.defaultView;
  if (!body || !view) {
    return 0;
  }
  const range = doc.createRange();
  range.selectNodeContents(body);
  const style = view.getComputedStyle(body);
  const edges = [
    style.paddingLeft,
    style.paddingRight,
    style.borderLeftWidth,
    style.borderRightWidth,
  ].reduce((sum, value) => sum + (Number.parseFloat(value) || 0), 0);
  return Math.round(range.getBoundingClientRect().width + edges);
}

/** Safe chapter loading, failures that surface, and no page-lifetime listeners. */
export function hardenRendition(rendition: Rendition, { book, assets }: OpenBook): void {
  const inner = internalsOf<RenditionInternals>(rendition);
  const { spine } = internalsOf<BookInternals>(book);

  const chapters = new Map(
    spine.spineItems.map((section) => [bookPath(section.url), section.href] as const),
  );

  const context = (section: Section): ChapterContext => ({
    url: section.url,
    chapterHref: (path) => chapters.get(path) ?? null,
    assetUrl: (path) => assets.url(path),
    stylesheet: (path) => assets.stylesheet(path),
    css: (text, baseUrl) => assets.css(text, baseUrl),
    appOrigin: window.location.origin,
  });

  rendition.on("started", () => {
    const { manager } = inner;
    if (!manager) {
      return;
    }
    // epub.js also adds an `unload` listener that keeps every closed book in memory, and reports
    // the location after every scroll. The reader does its own, slower, reporting.
    manager.addEventListeners = () => {
      const onScroll = () => {
        manager.scrollTop = manager.container.scrollTop;
        manager.scrollLeft = manager.container.scrollLeft;
        manager.ignore = false;
      };
      manager._onScroll = onScroll;
      manager.container.addEventListener("scroll", onScroll, { passive: true });
    };
    const createView = manager.createView.bind(manager);
    manager.createView = (...args) => {
      const view = createView(...args);
      view.load = async (markup) => {
        const chapter = context(view.section);
        const clean = await sanitizeChapter(markup, chapter).catch(() =>
          sanitizeChapter(BROKEN_CHAPTER, chapter),
        );
        view.section.output = undefined;
        await fillFrame(view, clean);
        return new Promise((resolve) => {
          view.onLoad(null, {
            resolve: (contents) => {
              internalsOf<{ textWidth: () => number }>(contents).textWidth = () =>
                chapterTextWidth(view.iframe?.contentDocument);
              resolve(contents);
            },
          });
        });
      };
      return view;
    };
  });

  // epub.js only emits this, and display() would wait forever.
  rendition.on("displayerror", (error: unknown) => {
    inner.displaying?.reject(error);
  });
}

export function destroyRendition(rendition: Rendition): void {
  const { manager } = internalsOf<RenditionInternals>(rendition);
  try {
    rendition.destroy();
  } catch {
    // already torn down
  }
  if (manager) {
    // A queued frame may still ask where the reader is.
    manager.currentLocation = () => null;
  }
}

/** Rejects after `ms` of visible time; a tab opened in the background isn't slow. */
export function visibleTimeout(ms: number): { promise: Promise<never>; stop: () => void } {
  let timer: ReturnType<typeof setInterval> | undefined;
  const promise = new Promise<never>((_resolve, reject) => {
    let left = ms;
    timer = setInterval(() => {
      if (document.visibilityState !== "hidden") {
        left -= 250;
      }
      if (left <= 0) {
        clearInterval(timer);
        reject(new Error("Timed out"));
      }
    }, 250);
  });
  return { promise, stop: () => clearInterval(timer) };
}
