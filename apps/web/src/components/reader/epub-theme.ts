import type { EpubBookTheme, EpubDisplaySettings, EpubFontFace } from "@/components/reader/epub-types";

export const THEME_STYLE_ID = "readshelf-book-theme";
/** Marks elements whose ink we rewrote for dark/sepia (restored in light). */
export const RS_INK_ATTR = "data-rs-ink";

const BASE_LINE_HEIGHT = 1.65;

export const FONT_STACKS: Record<EpubFontFace, string | null> = {
  serif: 'Literata, Georgia, "Times New Roman", serif',
  sans: '"Source Sans 3", "Segoe UI", system-ui, sans-serif',
  publisher: null,
};

export const THEME_STYLES: Record<
  EpubBookTheme,
  { host: string; desk: string; bg: string; fg: string }
> = {
  light: { host: "bg-[#e8e4dc]", desk: "#e8e4dc", bg: "#f7f4ef", fg: "#1c1917" },
  dark: { host: "bg-[#0c0a09]", desk: "#0c0a09", bg: "#1c1917", fg: "#f5f5f4" },
  sepia: { host: "bg-[#ddd0b8]", desk: "#ddd0b8", bg: "#f0e6d2", fg: "#3f2e1f" },
};

export type Rgb = { r: number; g: number; b: number; a: number };

/**
 * Theme CSS that keeps publisher layout (colors, panels, images).
 * Light = original publisher colors. Dark/sepia only flip the paper + default ink;
 * accent colors are preserved by retintNeutralInk() (not blanket-whitened).
 */
export function themeCss(settings: EpubDisplaySettings): string {
  const { theme, fontFace, lineHeightPct, letterSpacing, align } = settings;
  const { bg, fg, desk } = THEME_STYLES[theme];
  const stack = FONT_STACKS[fontFace];
  const fontRule = stack ? `font-family: ${stack} !important;` : "";
  const fontOnText = stack ? `font-family: ${stack} !important;` : "";
  const lineHeight = (BASE_LINE_HEIGHT * (lineHeightPct / 100)).toFixed(3);
  const tracking = `${letterSpacing}px`;
  const paper =
    theme === "light"
      ? ""
      : `
    html {
      background: ${desk} !important;
      background-color: ${desk} !important;
    }
    body, .body, #body {
      background: ${bg} !important;
      background-color: ${bg} !important;
      color: ${fg} !important;
    }
  `;

  return `
    html {
      width: 100% !important;
      max-width: 100% !important;
      overflow-x: hidden !important;
      box-sizing: border-box !important;
    }
    body, .body, #body {
      ${fontRule}
      line-height: ${lineHeight} !important;
      letter-spacing: ${tracking} !important;
      text-align: ${align} !important;
      margin: 0 auto !important;
      padding: 1rem 5% !important;
      max-width: 48rem !important;
      width: 100% !important;
      min-height: 100% !important;
      overflow-x: hidden !important;
      box-sizing: border-box !important;
      word-wrap: break-word !important;
      overflow-wrap: anywhere !important;
    }
    *, *::before, *::after { box-sizing: border-box !important; }
    body p, body li, body td, body th, body h1, body h2, body h3, body h4, body h5, body h6 {
      ${fontOnText}
      max-width: 100% !important;
      white-space: normal !important;
      word-wrap: break-word !important;
      overflow-wrap: anywhere !important;
      line-height: inherit !important;
    }
    img, svg, video, canvas, table, pre {
      max-width: 100% !important;
      height: auto !important;
    }
    ${paper}
  `;
}

export function parseCssColor(value: string): Rgb | null {
  const m = value.match(
    /rgba?\(\s*([\d.]+)[%]?\s*[, ]\s*([\d.]+)[%]?\s*[, ]\s*([\d.]+)[%]?(?:\s*[,/]\s*([\d.]+)%?)?\s*\)/i,
  );
  if (!m) {return null;}
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] === undefined ? 1 : Number(m[4]) > 1 ? Number(m[4]) / 100 : Number(m[4]),
  };
}

export function isNeutralInk(rgb: Rgb): boolean {
  const max = Math.max(rgb.r, rgb.g, rgb.b);
  const min = Math.min(rgb.r, rgb.g, rgb.b);
  const sat = max <= 0 ? 0 : (max - min) / max;
  return sat < 0.18;
}

export function relativeLuminance(rgb: Rgb): number {
  return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
}

export function restoreNeutralInk(doc: Document) {
  for (const node of doc.querySelectorAll(`[${RS_INK_ATTR}]`)) {
    if (!(node instanceof HTMLElement)) {continue;}
    node.style.removeProperty("color");
    node.style.removeProperty("-webkit-text-fill-color");
    node.removeAttribute(RS_INK_ATTR);
  }
}

/**
 * Dark/sepia: rewrite only gray/black publisher ink so it stays readable.
 * Leave blues, reds, and other accent colors alone.
 */
export function retintNeutralInk(doc: Document, fg: string) {
  restoreNeutralInk(doc);
  const view = doc.defaultView;
  const root = doc.body;
  if (!view || !root) {return;}

  for (const node of root.querySelectorAll("*")) {
    if (!(node instanceof HTMLElement)) {continue;}
    const tag = node.tagName;
    if (tag === "IMG" || tag === "SVG" || tag === "VIDEO" || tag === "CANVAS" || tag === "SOURCE") {
      continue;
    }
    const computed = view.getComputedStyle(node);
    const rgb = parseCssColor(computed.color);
    if (!rgb || rgb.a < 0.05) {continue;}
    if (!isNeutralInk(rgb)) {continue;}
    if (relativeLuminance(rgb) >= 0.55) {continue;}
    node.style.setProperty("color", fg, "important");
    node.setAttribute(RS_INK_ATTR, "1");
  }
}

export type EpubContentsLike = {
  document?: Document | null;
  addStylesheetCss?: (css: string, key: string) => Promise<unknown> | void;
};

export function paintThemeIntoContents(contents: EpubContentsLike, settings: EpubDisplaySettings) {
  const css = themeCss(settings);
  const doc = contents.document;
  if (doc) {
    let style = doc.getElementById(THEME_STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = doc.createElement("style");
      style.id = THEME_STYLE_ID;
      (doc.head ?? doc.documentElement).appendChild(style);
    }
    style.textContent = css;
    if (settings.theme === "light") {
      restoreNeutralInk(doc);
    } else {
      retintNeutralInk(doc, THEME_STYLES[settings.theme].fg);
    }
  }
  try {
    void contents.addStylesheetCss?.(css, THEME_STYLE_ID);
  } catch {
    // contents may already be torn down (mode switch / unmount)
  }
}

/**
 * epubjs races on teardown (React Strict Mode remount, Pages↔Scroll):
 * 1) replacements().then(replaceCss) — resources already nulled → TypeError
 * 2) openContainer still running after destroy sets archived=false → HTTP GET
 *    `/META-INF/container.xml` on the Next origin → console 404
 * Stub instance methods before destroy so pending work fails closed.
 */
export function safeDestroyEpubBook(book: object): void {
  const dead = () => Promise.reject(new Error("Book destroyed"));
  const b = book as {
    load?: (...args: Array<unknown>) => unknown;
    request?: (...args: Array<unknown>) => unknown;
    destroy?: () => void;
    archive?: { request?: (...args: Array<unknown>) => unknown } | null;
    resources?: { replaceCss?: (...args: Array<unknown>) => unknown } | null;
  };
  b.load = dead;
  b.request = dead;
  if (b.archive && typeof b.archive === "object") {
    b.archive.request = dead;
  }
  if (b.resources && typeof b.resources === "object") {
    Object.defineProperty(b.resources, "replaceCss", {
      value: () => Promise.resolve([]),
      writable: true,
      configurable: true,
    });
  }
  try {
    b.destroy?.();
  } catch {
    // ignore teardown races
  }
}
