import { describe, expect, it, vi } from "vitest";
import type { EpubDisplaySettings } from "@/components/reader/epub-types";
import {
  RS_INK_ATTR,
  THEME_STYLES,
  isNeutralInk,
  paintThemeIntoContents,
  parseCssColor,
  relativeLuminance,
  restoreNeutralInk,
  retintNeutralInk,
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

describe("retintNeutralInk", () => {
  it("recolors black ink but leaves blue accents", () => {
    document.body.innerHTML = `
      <p id="body-ink" style="color: rgb(0, 0, 0)">Black</p>
      <span id="accent" style="color: rgb(30, 90, 200)">Blue</span>
    `;
    const fg = THEME_STYLES.dark.fg;
    retintNeutralInk(document, fg);

    const bodyInk = document.getElementById("body-ink")!;
    const accent = document.getElementById("accent")!;
    expect(bodyInk.getAttribute(RS_INK_ATTR)).toBe("1");
    expect(bodyInk.style.getPropertyValue("color")).toBe(fg);
    expect(accent.getAttribute(RS_INK_ATTR)).toBeNull();
    expect(accent.style.getPropertyValue("color")).toBe("rgb(30, 90, 200)");
  });

  it("restore clears rewrites for light/original mode", () => {
    document.body.innerHTML = `<p id="body-ink" style="color: rgb(0, 0, 0)">Black</p>`;
    retintNeutralInk(document, THEME_STYLES.dark.fg);
    restoreNeutralInk(document);
    const el = document.getElementById("body-ink")!;
    expect(el.getAttribute(RS_INK_ATTR)).toBeNull();
    expect(el.style.getPropertyValue("color")).toBe("rgb(0, 0, 0)");
  });
});

describe("paintThemeIntoContents", () => {
  it("does not throw when contents has no document / broken addStylesheetCss", () => {
    expect(() =>
      paintThemeIntoContents(
        {
          document: null,
          addStylesheetCss: () => {
            throw new Error("contents gone");
          },
        },
        baseSettings,
      ),
    ).not.toThrow();
  });

  it("injects style into document for light without retinting accents", () => {
    document.head.innerHTML = "";
    document.body.innerHTML = `<span id="accent" style="color: rgb(200, 40, 40)">Red</span>`;
    paintThemeIntoContents({ document }, { ...baseSettings, theme: "light" });
    expect(document.getElementById("readshelf-book-theme")).toBeTruthy();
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
