import type {
  EpubBookTheme,
  EpubDisplaySettings,
  EpubFontFace,
  EpubMargin,
} from "@/components/reader/epub-types";

export const THEME_STYLE_ID = "readshelf-book-theme";
/** Marks elements whose ink we rewrote for dark/sepia (restored in light). */
export const RS_INK_ATTR = "data-rs-ink";

/** Marks tables wider than the page. */
export const WIDE_ATTR = "data-rs-wide";

const BASE_LINE_HEIGHT = 1.65;

export const FONT_STACKS: Record<EpubFontFace, string | null> = {
  serif: 'Literata, Georgia, "Times New Roman", serif',
  sans: "Geist, ui-sans-serif, system-ui, sans-serif",
  atkinson: '"Atkinson Hyperlegible Next", ui-sans-serif, system-ui, sans-serif',
  opendyslexic: 'OpenDyslexic, "Comic Sans MS", ui-sans-serif, system-ui, sans-serif',
  publisher: null,
};

/**
 * Book surfaces use the Round 5 page tokens (reader.md). The desk fills
 * whatever the page does not; bars follow the matching light/dark reader theme.
 */
export const THEME_STYLES: Record<
  EpubBookTheme,
  { host: string; desk: string; bg: string; fg: string; link: string }
> = {
  light: { host: "bg-[#f6f6f3]", desk: "#f6f6f3", bg: "#ffffff", fg: "#1c1c1e", link: "#1d4ed8" },
  sepia: { host: "bg-[#ece2ce]", desk: "#ece2ce", bg: "#f5ecd9", fg: "#3b2f22", link: "#1e40af" },
  dark: { host: "bg-[#0b0b0d]", desk: "#0b0b0d", bg: "#16161a", fg: "#d9d9de", link: "#93b4ff" },
};

/** WCAG AA for body text. */
const MIN_CONTRAST = 4.5;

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
 * accent colors are kept by retintInk() unless they would be hard to read.
 */
export function themeCss(settings: EpubDisplaySettings): string {
  const { theme, fontFace, lineHeightPct, letterSpacing, align, margin, layout } = settings;
  const { bg, fg, desk, link } = THEME_STYLES[theme];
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
    body div, body section, body article, body aside, body figure, body blockquote {
      max-width: 100% !important;
    }
    /* Long code lines wrap; indentation stays. */
    pre, pre code, pre samp, pre kbd, pre span {
      white-space: pre-wrap !important;
      overflow-wrap: anywhere !important;
    }
    /* Whole words set a table's width. One that still doesn't fit scrolls sideways by itself. */
    body td, body th, body td *, body th * {
      overflow-wrap: break-word !important;
    }
    [${WIDE_ATTR}="scroll"] {
      display: block !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
    }
    [${WIDE_ATTR}="squeeze"] td, [${WIDE_ATTR}="squeeze"] th,
    [${WIDE_ATTR}="squeeze"] td *, [${WIDE_ATTR}="squeeze"] th * {
      overflow-wrap: anywhere !important;
    }
    /* No weight, so any book style for links wins. */
    :where(a[data-rs-link], a[href]) {
      color: ${link};
      text-decoration: underline;
      cursor: pointer;
    }
    ${layout === "pages" ? "html { touch-action: pan-y pinch-zoom; }" : ""}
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

/** WCAG relative luminance, 0 to 1. */
export function relativeLuminance(rgb: Rgb): number {
  const channel = (value: number) => {
    const v = value / 255;
    return value <= 10 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return { r: value >> 16, g: (value >> 8) & 255, b: value & 255, a: 1 };
}

function over(top: Rgb, base: Rgb): Rgb {
  const mix = (x: number, y: number) => x * top.a + y * (1 - top.a);
  return { r: mix(top.r, base.r), g: mix(top.g, base.g), b: mix(top.b, base.b), a: 1 };
}

let colorCanvas: CanvasRenderingContext2D | null | undefined;

/** Computed colors are usually rgb(); oklch(), color() and lab() go through a canvas. */
function readColor(value: string): Rgb | null {
  const plain = parseCssColor(value);
  if (plain || !value || value === "transparent") {
    return plain;
  }
  if (colorCanvas === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    colorCanvas = canvas.getContext?.("2d", { willReadFrequently: true }) ?? null;
  }
  if (!colorCanvas) {
    return null;
  }
  colorCanvas.clearRect(0, 0, 1, 1);
  colorCanvas.fillStyle = "#000";
  colorCanvas.fillStyle = value;
  colorCanvas.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = colorCanvas.getImageData(0, 0, 1, 1).data;
  return { r, g, b, a: a / 255 };
}

const toCss = (rgb: Rgb) =>
  `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`;

/** Ink that reads on `bg`: the same hue where possible, the page ink for blacks and grays. */
export function readableInk(ink: Rgb, bg: Rgb, pageInk: string): string | null {
  if (contrastRatio(over(ink, bg), bg) >= MIN_CONTRAST) {
    return null;
  }
  if (isNeutralInk(ink)) {
    for (const candidate of [pageInk, "#1c1c1e", "#ffffff", "#000000"]) {
      if (contrastRatio(hexToRgb(candidate), bg) >= MIN_CONTRAST) {
        return candidate;
      }
    }
  }
  const white = hexToRgb("#ffffff");
  const black = hexToRgb("#000000");
  const goal = contrastRatio(white, bg) >= contrastRatio(black, bg) ? white : black;
  for (let step = 0.1; step < 1; step += 0.1) {
    // Rounded first: the browser paints the rounded color.
    const css = toCss(over({ ...goal, a: step }, { ...ink, a: 1 }));
    const mixed = parseCssColor(css);
    if (mixed && contrastRatio(mixed, bg) >= MIN_CONTRAST) {
      return css;
    }
  }
  return toCss(goal);
}

type SavedStyle = { property: string; value: string; priority: string };
const originalStyles = new WeakMap<Element, Array<SavedStyle>>();

function overrideStyle(element: HTMLElement, property: string, value: string) {
  const saved = originalStyles.get(element) ?? [];
  saved.push({
    property,
    value: element.style.getPropertyValue(property),
    priority: element.style.getPropertyPriority(property),
  });
  originalStyles.set(element, saved);
  element.style.setProperty(property, value, "important");
  element.setAttribute(RS_INK_ATTR, "1");
}

export function restoreInk(doc: Document) {
  for (const node of doc.querySelectorAll(`[${RS_INK_ATTR}]`)) {
    const element = node as HTMLElement;
    for (const { property, value, priority } of originalStyles.get(node) ?? []) {
      if (value) {
        element.style.setProperty(property, value, priority);
      } else {
        element.style.removeProperty(property);
      }
    }
    originalStyles.delete(node);
    node.removeAttribute(RS_INK_ATTR);
  }
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * Night/sepia: every piece of text must read against what is really behind it, whether that is
 * our paper or the book's own pale table, code block or tip box.
 */
export function retintInk(doc: Document, pageInk: string, paper: string) {
  restoreInk(doc);
  const view = doc.defaultView;
  const root = doc.body;
  if (!view || !root) {
    return;
  }
  const backgrounds = new Map<Element, Rgb>([[root, hexToRgb(paper)]]);
  const changes: Array<{ element: HTMLElement; property: string; value: string }> = [];

  // Read everything before writing: one layout pass, and no reads of half-changed colors.
  for (const node of root.querySelectorAll("*")) {
    if (node.namespaceURI === SVG_NAMESPACE || !("style" in node)) {
      continue;
    }
    const element = node as HTMLElement;
    const computed = view.getComputedStyle(node);
    const behind = (node.parentElement && backgrounds.get(node.parentElement)) || hexToRgb(paper);
    const own = readColor(computed.backgroundColor);
    const background = own && own.a > 0 ? over(own, behind) : behind;
    backgrounds.set(node, background);

    // Text over a picture can't be measured, so the picture behind text is left out.
    if (
      computed.backgroundImage &&
      computed.backgroundImage !== "none" &&
      node.textContent?.trim()
    ) {
      changes.push({ element, property: "background-image", value: "none" });
    }
    const hasText =
      node.tagName === "LI" ||
      Array.from(node.childNodes).some((child) => child.nodeType === 3 && child.nodeValue?.trim());
    const ink = hasText ? readColor(computed.color) : null;
    const readable = ink && ink.a >= 0.05 ? readableInk(ink, background, pageInk) : null;
    if (readable) {
      changes.push({ element, property: "color", value: readable });
    }
  }
  for (const { element, property, value } of changes) {
    overrideStyle(element, property, value);
  }
}

/** Tables that don't fit scroll sideways. In Pages mode a tall one must break, so it squeezes. */
export function fitWideTables(doc: Document, layout: EpubDisplaySettings["layout"]) {
  const tables = Array.from(doc.querySelectorAll<HTMLElement>("body table"));
  for (const table of tables) {
    table.removeAttribute(WIDE_ATTR);
  }
  const wide = tables.filter((table) => {
    const parent = table.parentElement;
    return parent && !parent.closest("table") && table.scrollWidth > parent.clientWidth + 1;
  });
  const pageHeight = doc.documentElement.clientHeight;
  const tall = new Set(
    layout === "pages" ? wide.filter((table) => table.offsetHeight > pageHeight * 0.8) : [],
  );
  for (const table of wide) {
    table.setAttribute(WIDE_ATTR, tall.has(table) ? "squeeze" : "scroll");
  }
}

export type EpubContentsLike = {
  document?: Document | null;
};

/** An iframe has its own font registry. Reuse the app's self-hosted font faces. */
export function readerFontCss(source: Document): string {
  const faces: Array<string> = [];
  const collect = (rules: CSSRuleList, base: string) => {
    for (const rule of Array.from(rules)) {
      if (rule.type === 5 && /Literata|Geist|Atkinson Hyperlegible|OpenDyslexic/.test(rule.cssText)) {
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

/**
 * Waits (briefly) for the chosen face to arrive in each chapter, so the page is measured with the real
 * letters and the reader's place doesn't slide when the font swaps in.
 */
export async function waitForFontFace(
  chapters: ReadonlyArray<EpubContentsLike>,
  stack: string | null,
  limitMs = 2000,
): Promise<void> {
  if (!stack) {
    return;
  }
  const loads = chapters.flatMap((chapter) => {
    const fonts = chapter.document?.fonts;
    return fonts ? [fonts.load(`400 1em ${stack}`, "a"), fonts.load(`700 1em ${stack}`, "a")] : [];
  });
  await Promise.race([
    Promise.allSettled(loads),
    new Promise<void>((resolve) => {
      setTimeout(resolve, limitMs);
    }),
  ]);
}

export function paintThemeIntoContents(contents: EpubContentsLike, settings: EpubDisplaySettings) {
  const doc = contents.document;
  if (!doc) {
    return;
  }
  let style = doc.getElementById(THEME_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement("style");
    style.id = THEME_STYLE_ID;
  }
  style.textContent = themeCss(settings);
  // Last in the head, so it follows every book style.
  (doc.head ?? doc.documentElement).append(style);
  const { fg, bg } = THEME_STYLES[settings.theme];
  if (settings.theme === "light") {
    restoreInk(doc);
  } else {
    retintInk(doc, fg, bg);
  }
  fitWideTables(doc, settings.layout);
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
