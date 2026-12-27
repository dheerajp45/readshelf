import { describe, expect, it, vi } from "vitest";
import type { EpubDisplaySettings } from "@/components/reader/epub-types";
import {
  RS_INK_ATTR,
  FONT_STACKS,
  THEME_STYLES,
  WIDE_ATTR,
  readerFontCss,
  waitForFontFace,
  contrastRatio,
  fitWideTables,
  isNeutralInk,
  paintThemeIntoContents,
  parseCssColor,
  readableInk,
  relativeLuminance,
  restoreInk,
  retintInk,
  safeDestroyEpubBook,
  themeCss,
} from "@/components/reader/epub-theme";

const baseSettings: EpubDisplaySettings = {
  theme: "light",
  fontFace: "serif",
  fontPct: 100,
  lineHeightPct: 100,
  letterSpacing: 0,
  align: "left",
  margin: "medium",
  layout: "scroll",
  pageLayout: "single",
};

describe("themeCss", () => {
  it("light mode does not force child text colors (keeps publisher accents)", () => {
    const css = themeCss({ ...baseSettings, theme: "light" });
    expect(css).not.toMatch(/body p,\s*body span/);
    expect(css).not.toContain("-webkit-text-fill-color");
    expect(css).not.toContain("background-color: transparent");
    // Light paper/desk are independent of app theme; publisher accent ink remains intact.
    expect(css).not.toContain(THEME_STYLES.dark.bg);
    expect(css).toContain(THEME_STYLES.light.desk);
  });

  it("dark mode sets paper + body ink but does not blanket-whiten every tag", () => {
    const css = themeCss({ ...baseSettings, theme: "dark" });
    expect(css).toContain(THEME_STYLES.dark.bg);
    expect(css).toContain(THEME_STYLES.dark.fg);
    expect(css).not.toMatch(/body p,\s*body span,\s*body li,\s*body a/);
    expect(css).not.toContain("-webkit-text-fill-color");
  });

  it("sepia sets paper without wiping child backgrounds", () => {
    const css = themeCss({ ...baseSettings, theme: "sepia" });
    expect(css).toContain(THEME_STYLES.sepia.bg);
    expect(css).not.toContain("background-color: transparent");
  });

  it("leaves paginated column dimensions to the renderer", () => {
    const css = themeCss({ ...baseSettings, layout: "pages" });
    expect(css).not.toMatch(/(?:^|[;\s])width: 100% !important/);
    expect(css).not.toContain("overflow-x: hidden");
    expect(css).not.toContain("padding: 2.5rem");
  });
});

describe("book fonts", () => {
  it("sets the easier-to-read fonts on the chapter, with fallbacks", () => {
    const easy = themeCss({ ...baseSettings, fontFace: "atkinson" });
    const dyslexic = themeCss({ ...baseSettings, fontFace: "opendyslexic" });
    expect(easy).toContain(`font-family: ${FONT_STACKS.atkinson} !important`);
    expect(easy).toContain('"Atkinson Hyperlegible Next"');
    expect(dyslexic).toContain(`font-family: ${FONT_STACKS.opendyslexic} !important`);
    expect(dyslexic).toMatch(/OpenDyslexic, .*sans-serif/);
  });

  it("leaves the publisher's font alone", () => {
    expect(themeCss({ ...baseSettings, fontFace: "publisher" })).not.toContain("font-family");
  });

  it("copies the self-hosted face rules into the chapter with absolute addresses", () => {
    const rules = [
      '@font-face { font-family: "Atkinson Hyperlegible Next"; src: url("/fonts/a.woff2"); }',
      '@font-face { font-family: OpenDyslexic; src: url(/fonts/d.woff2); }',
      '@font-face { font-family: "Somebody Else"; src: url("/x.woff2"); }',
    ].map((cssText) => ({ type: 5, cssText }));
    const sheet = { href: "https://app.test/_next/main.css", cssRules: rules };
    const source = Object.assign(document.implementation.createHTMLDocument("t"), {});
    Object.defineProperty(source, "baseURI", { value: "https://app.test/read/1" });
    Object.defineProperty(source, "styleSheets", { value: [sheet] });
    const css = readerFontCss(source);
    expect(css).toContain('url("https://app.test/fonts/a.woff2")');
    expect(css).toContain('url("https://app.test/fonts/d.woff2")');
    expect(css).not.toContain("Somebody Else");
  });

  it("waits for a face to load, but not forever", async () => {
    const load = vi.fn(() => new Promise<Array<FontFace>>(() => {}));
    const chapterDocument = document.implementation.createHTMLDocument("c");
    Object.defineProperty(chapterDocument, "fonts", { value: { load } });
    const chapter = { document: chapterDocument };
    await waitForFontFace([chapter], FONT_STACKS.opendyslexic, 20);
    expect(load).toHaveBeenCalledTimes(2);
    await expect(waitForFontFace([chapter], null)).resolves.toBeUndefined();
  });
});

describe("ink classification", () => {
  it("parses classic and modern rgb()", () => {
    expect(parseCssColor("rgb(0, 0, 0)")).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(parseCssColor("rgb(10 20 30 / 0.5)")).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
  });

  it("treats black/gray as neutral and saturated colors as accents", () => {
    expect(isNeutralInk({ r: 0, g: 0, b: 0, a: 1 })).toBe(true);
    expect(isNeutralInk({ r: 80, g: 80, b: 80, a: 1 })).toBe(true);
    expect(isNeutralInk({ r: 30, g: 90, b: 200, a: 1 })).toBe(false);
    expect(isNeutralInk({ r: 200, g: 40, b: 40, a: 1 })).toBe(false);
  });

  it("relative luminance is low for black and high for white", () => {
    expect(relativeLuminance({ r: 0, g: 0, b: 0, a: 1 })).toBeLessThan(0.1);
    expect(relativeLuminance({ r: 255, g: 255, b: 255, a: 1 })).toBeGreaterThan(0.9);
  });
});

describe("readableInk", () => {
  const rgb = (value: string) => parseCssColor(value)!;
  const { bg, fg } = THEME_STYLES.dark;
  const night = rgb("rgb(22, 22, 26)");

  it("leaves ink that already reads", () => {
    expect(bg).toBe("#16161a");
    expect(readableInk(rgb("rgb(150, 180, 255)"), night, fg)).toBeNull();
  });

  it("uses page ink for black text on the page and dark ink on a pale box", () => {
    expect(readableInk(rgb("rgb(0, 0, 0)"), night, fg)).toBe(fg);
    expect(readableInk(rgb("rgb(217, 217, 222)"), rgb("rgb(255, 248, 220)"), fg)).toBe("#1c1c1e");
  });

  it.each([
    ["rgb(0, 0, 238)", "rgb(22, 22, 26)"],
    ["rgb(200, 40, 40)", "rgb(245, 236, 217)"],
    ["rgb(120, 200, 120)", "rgb(232, 238, 247)"],
    ["rgb(128, 120, 60)", "rgb(128, 128, 128)"],
  ])("brings %s on %s to 4.5:1", (ink, paper) => {
    const fixed = readableInk(rgb(ink), rgb(paper), fg);
    const used = fixed?.startsWith("#") ? "rgb(28, 28, 30)" : (fixed ?? ink);
    expect(contrastRatio(rgb(used), rgb(paper))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("retintInk", () => {
  const { fg, bg } = THEME_STYLES.dark;

  it("reads the background behind each piece of text", () => {
    document.body.innerHTML = `
      <p id="page" style="color: rgb(0, 0, 0)">Black</p>
      <div style="background-color: rgb(255, 248, 220)"><p id="tip" style="color: rgb(51, 51, 51)">Tip</p></div>
      <a id="link" style="color: rgb(0, 0, 238)">Link</a>
    `;
    retintInk(document, fg, bg);
    const color = (id: string) => document.getElementById(id)!.style.getPropertyValue("color");
    expect(color("page")).toBe(fg);
    expect(color("tip")).toBe("rgb(51, 51, 51)");
    expect(document.getElementById("tip")!.getAttribute(RS_INK_ATTR)).toBeNull();
    expect(contrastRatio(parseCssColor(color("link"))!, parseCssColor("rgb(22, 22, 26)")!)).toBeGreaterThanOrEqual(4.5);
  });

  it("restore clears rewrites for light/original mode", () => {
    document.body.innerHTML = `<p id="ink" style="color: rgb(0, 0, 0)">Black</p>`;
    retintInk(document, fg, bg);
    restoreInk(document);
    const el = document.getElementById("ink")!;
    expect(el.getAttribute(RS_INK_ATTR)).toBeNull();
    expect(el.style.getPropertyValue("color")).toBe("rgb(0, 0, 0)");
  });
});

describe("fitWideTables", () => {
  it("scrolls a wide table, and squeezes a tall one in Pages mode", () => {
    document.body.innerHTML = `<div id="box"><table id="t"><tr><td>1</td></tr></table></div>`;
    const table = document.getElementById("t")!;
    const size = (el: Element, name: string, value: number) =>
      Object.defineProperty(el, name, { value, configurable: true });
    size(document.getElementById("box")!, "clientWidth", 300);
    size(table, "scrollWidth", 900);
    size(table, "offsetHeight", 2000);
    size(document.documentElement, "clientHeight", 700);
    fitWideTables(document, "scroll");
    expect(table.getAttribute(WIDE_ATTR)).toBe("scroll");
    fitWideTables(document, "pages");
    expect(table.getAttribute(WIDE_ATTR)).toBe("squeeze");
    size(table, "scrollWidth", 300);
    fitWideTables(document, "pages");
    expect(table.getAttribute(WIDE_ATTR)).toBeNull();
  });
});

describe("paintThemeIntoContents", () => {
  it("does not throw when the chapter is gone", () => {
    expect(() => paintThemeIntoContents({ document: null }, baseSettings)).not.toThrow();
  });

  it("keeps one style, last in the head, and leaves light ink alone", () => {
    document.head.innerHTML = "";
    document.body.innerHTML = `<span id="accent" style="color: rgb(200, 40, 40)">Red</span>`;
    for (const theme of ["dark", "light", "dark", "light"] as const) {
      paintThemeIntoContents({ document }, { ...baseSettings, theme });
      document.head.append(document.createElement("style"));
    }
    paintThemeIntoContents({ document }, { ...baseSettings, theme: "light" });
    expect(document.querySelectorAll("#readshelf-book-theme")).toHaveLength(1);
    expect(document.head.lastElementChild?.id).toBe("readshelf-book-theme");
    expect(document.getElementById("accent")!.getAttribute(RS_INK_ATTR)).toBeNull();
  });
});

describe("safeDestroyEpubBook", () => {
  it("stubs replaceCss so a pending replacements race does not throw", async () => {
    const replaceCss = vi.fn(() => {
      throw new Error("should not run real replaceCss");
    });
    const resources = { replaceCss };
    const destroy = vi.fn(() => {
      (book as { resources: unknown }).resources = undefined;
      (book as { archived: boolean }).archived = false;
    });
    const book = { resources, destroy, archived: true };

    safeDestroyEpubBook(book);
    expect(destroy).toHaveBeenCalled();
    await expect(Promise.resolve(resources.replaceCss())).resolves.toEqual([]);
    expect(replaceCss).not.toHaveBeenCalled();
  });

  it("stubs load/request so post-destroy open cannot HTTP-fetch container.xml", async () => {
    const networkLoad = vi.fn(() => Promise.resolve("<container/>"));
    const book: {
      archived: boolean;
      load: (...args: Array<unknown>) => unknown;
      request: (...args: Array<unknown>) => unknown;
      archive: { request: ReturnType<typeof vi.fn> } | null;
      destroy: ReturnType<typeof vi.fn>;
    } = {
      archived: true,
      load: networkLoad,
      request: networkLoad,
      archive: { request: vi.fn() },
      destroy: vi.fn(() => {
        book.archived = false;
        book.archive = null;
      }),
    };

    safeDestroyEpubBook(book);
    expect(book.destroy).toHaveBeenCalled();
    await expect(book.load("META-INF/container.xml")).rejects.toThrow(/destroyed/i);
    expect(networkLoad).not.toHaveBeenCalled();
  });

  it("tolerates missing resources", () => {
    expect(() => safeDestroyEpubBook({ destroy: vi.fn() })).not.toThrow();
    expect(() => safeDestroyEpubBook({})).not.toThrow();
  });
});
