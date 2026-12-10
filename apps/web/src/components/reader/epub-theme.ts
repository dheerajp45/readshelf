import type {
  EpubBookTheme,
  EpubDisplaySettings,
  EpubFontFace,
  EpubMargin,
} from "@/components/reader/epub-types";

export const THEME_STYLE_ID = "readshelf-book-theme";
/** Marks elements whose ink we rewrote for dark/sepia (restored in light). */
export const RS_INK_ATTR = "data-rs-ink";

const BASE_LINE_HEIGHT = 1.65;

export const FONT_STACKS: Record<EpubFontFace, string | null> = {
  serif: 'Literata, Georgia, "Times New Roman", serif',
  sans: '"Source Sans 3", "Segoe UI", system-ui, sans-serif',
  publisher: null,
};

/**
 * Book surfaces are independent of the app theme (DESIGN_PLAN §7): a dark app may
 * surround a light book page. The desk colour fills whatever the page does not.
 */
export const THEME_STYLES: Record<
  EpubBookTheme,
  { host: string; desk: string; bg: string; fg: string }
> = {
  light: { host: "bg-[#e6e7ea]", desk: "#e6e7ea", bg: "#fdfdfb", fg: "#141517" },
  sepia: { host: "bg-[#ded3bf]", desk: "#ded3bf", bg: "#f6efe2", fg: "#2a231b" },
  dark: { host: "bg-[#0d0d0d]", desk: "#0d0d0d", bg: "#181a1f", fg: "#e5e7eb" },
};

/** Gutter + page width per margin choice. Narrow margins hold more characters per line. */
export const MARGIN_METRICS: Record<EpubMargin, { pageWidth: number; gutter: number }> = {
  narrow: { pageWidth: 860, gutter: 26 },
  medium: { pageWidth: 780, gutter: 52 },
  wide: { pageWidth: 700, gutter: 92 },
};

export type Rgb = { r: number; g: number; b: number; a: number };

/**
 * Theme CSS that keeps publisher layout (colors, panels, images).
 * Light = publisher ink on our paper. Dark/sepia flip the paper + neutral ink;
 * accent colors are preserved by retintNeutralInk() (not blanket-whitened).
 */
export function themeCss(settings: EpubDisplaySettings): string {
  const { theme, fontFace, lineHeightPct, letterSpacing, align, margin, layout } = settings;
  const { bg, fg, desk } = THEME_STYLES[theme];
  const stack = FONT_STACKS[fontFace];
  const fontRule = stack ? `font-family: ${stack} !important;` : "";
  const lineHeight = (BASE_LINE_HEIGHT * (lineHeightPct / 100)).toFixed(3);
  const tracking = `${letterSpacing}px`;
  const metrics = MARGIN_METRICS[margin] ?? MARGIN_METRICS.medium;
  // epub.js owns column dimensions and horizontal overflow in Pages mode.
  const scrollGeometry =
    layout === "scroll"
      ? `
      margin: 0 auto !important;
      padding: 2.5rem ${metrics.gutter}px 4rem !important;
      max-width: ${metrics.pageWidth}px !important;
      width: 100% !important;
      min-height: 100% !important;
      overflow-x: hidden !important;`
      : "";
  const inkRule =
    theme === "light"
      ? ""
      : `
    body, .body, #body {
      color: ${fg} !important;
    }
  `;

  return `
    html {
      ${layout === "scroll" ? "width: 100% !important; max-width: 100% !important; overflow-x: hidden !important;" : ""}
      box-sizing: border-box !important;
      background: ${layout === "scroll" ? desk : bg} !important;
      background-color: ${layout === "scroll" ? desk : bg} !important;
    }
    body, .body, #body {
      ${fontRule}
      line-height: ${lineHeight} !important;
      letter-spacing: ${tracking} !important;
      text-align: ${align} !important;
      ${scrollGeometry}
      box-sizing: border-box !important;
      word-wrap: break-word !important;
      overflow-wrap: anywhere !important;
      background: ${bg} !important;
      background-color: ${bg} !important;
    }
    ${
      layout === "scroll"
        ? `@media (max-width: 640px) {
      body, .body, #body {
        padding: 1.5rem ${margin === "narrow" ? 16 : margin === "wide" ? 32 : 24}px 3.5rem !important;
      }
    }`
        : ""
    }
    *, *::before, *::after { box-sizing: border-box !important; }
    body p, body li, body td, body th, body h1, body h2, body h3, body h4, body h5, body h6 {
      ${fontRule}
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
    ${inkRule}
  `;
}

export function parseCssColor(value: string): Rgb | null {
  const m = value.match(
    /rgba?\(\s*([\d.]+)[%]?\s*[, ]\s*([\d.]+)[%]?\s*[, ]\s*([\d.]+)[%]?(?:\s*[,/]\s*([\d.]+)%?)?\s*\)/i,
  );
  if (!m) {
    return null;
  }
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
    if (!("style" in node)) {
      continue;
    }
    const element = node as HTMLElement;
    const original = originalInk.get(node);
    if (original?.value) {
      element.style.setProperty("color", original.value, original.priority);
    } else {
      element.style.removeProperty("color");
    }
    originalInk.delete(node);
    node.removeAttribute(RS_INK_ATTR);
  }
}

const originalInk = new WeakMap<Element, { value: string; priority: string }>();

/**
 * Dark/sepia: rewrite only gray/black publisher ink so it stays readable.
 * Leave blues, reds, and other accent colors alone.
 */
export function retintNeutralInk(doc: Document, fg: string) {
  restoreNeutralInk(doc);
  const view = doc.defaultView;
  const root = doc.body;
  if (!view || !root) {
    return;
  }

  for (const node of root.querySelectorAll("*")) {
    if (!("style" in node)) {
      continue;
    }
    const element = node as HTMLElement;
    const tag = node.tagName;
    if (tag === "IMG" || tag === "SVG" || tag === "VIDEO" || tag === "CANVAS" || tag === "SOURCE") {
      continue;
    }
    const computed = view.getComputedStyle(node);
    const rgb = parseCssColor(computed.color);
    if (!rgb || rgb.a < 0.05) {
      continue;
    }
    if (!isNeutralInk(rgb)) {
      continue;
    }
    if (relativeLuminance(rgb) >= 0.55) {
      continue;
    }
    originalInk.set(node, {
      value: element.style.getPropertyValue("color"),
      priority: element.style.getPropertyPriority("color"),
    });
    element.style.setProperty("color", fg, "important");
    node.setAttribute(RS_INK_ATTR, "1");
  }
}

export type EpubContentsLike = {
  document?: Document | null;
  addStylesheetCss?: (css: string, key: string) => Promise<unknown> | void;
};

/** An iframe has its own font registry. Reuse the app's self-hosted font faces. */
export function readerFontCss(source: Document): string {
  const faces: Array<string> = [];
  const collect = (rules: CSSRuleList, base: string) => {
    for (const rule of Array.from(rules)) {
      if (rule.type === 5 && /Literata|Source Sans 3/.test(rule.cssText)) {
        faces.push(
          rule.cssText.replaceAll(
            /url\(["']?([^"')]+)["']?\)/g,
            (_match, url: string) => `url("${new URL(url, base).href}")`,
          ),
        );
      } else if ("cssRules" in rule) {
        collect((rule as CSSGroupingRule).cssRules, base);
      }
    }
  };
  for (const sheet of Array.from(source.styleSheets)) {
    try {
      collect(sheet.cssRules, sheet.href ?? source.baseURI);
    } catch {
      /* Cross-origin publisher styles stay untouched. */
    }
  }
  return faces.join("\n");
}

export function paintThemeIntoContents(contents: EpubContentsLike, settings: EpubDisplaySettings) {
  const css = themeCss(settings);
  const doc = contents.document;
  if (doc) {
    let style = doc.getElementById(THEME_STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = doc.createElement("style");
      style.id = THEME_STYLE_ID;
      (doc.head ?? doc.documentElement).append(style);
    }
    style.textContent = css;
    if (settings.theme === "light") {
      restoreNeutralInk(doc);
    } else {
      retintNeutralInk(doc, THEME_STYLES[settings.theme].fg);
    }
  }
  const addStylesheet = async () => {
    await contents.addStylesheetCss?.(css, THEME_STYLE_ID);
  };
  void addStylesheet().catch(() => {
    // contents may already be torn down (mode switch / unmount)
  });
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
