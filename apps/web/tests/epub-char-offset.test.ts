import { describe, expect, it } from "vitest";
import {
  charOffsetFromContents,
  charOffsetWithinChapter,
  countReaderChars,
  readEpubScrollMetrics,
  readScrollMetrics,
  scrollRatioForCharOffset,
} from "@/components/reader/epub-char-offset";

describe("charOffsetWithinChapter", () => {
  it("stays 0 at chapter start when there is no scroll metrics", () => {
    expect(
      charOffsetWithinChapter({
        chapterLen: 1000,
        location: { index: 0, cfi: "epubcfi(/6/2)" },
      }),
    ).toBe(0);
  });

  it("advances with scroll inside the same chapter (the save bug)", () => {
    expect(
      charOffsetWithinChapter({
        chapterLen: 1000,
        location: { index: 2, cfi: "epubcfi(/6/6)" },
        scroll: { scrollTop: 500, scrollHeight: 2000, clientHeight: 1000 },
      }),
    ).toBe(500);
  });

  it("uses displayed page ratio in paginated mode", () => {
    expect(
      charOffsetWithinChapter({
        chapterLen: 1000,
        location: {
          index: 0,
          cfi: "x",
          displayed: { page: 3, total: 10 },
        },
      }),
    ).toBe(200);
  });

  it("takes max of scroll and displayed when both disagree", () => {
    // Container reports scrollTop 0 (false zero) but displayed advanced
    expect(
      charOffsetWithinChapter({
        chapterLen: 1000,
        location: { index: 0, cfi: "x", displayed: { page: 6, total: 10 } },
        scroll: { scrollTop: 0, scrollHeight: 2000, clientHeight: 500 },
      }),
    ).toBe(500);
  });

  it("prefers CFI-derived offset when scroll lies at 0", () => {
    expect(
      charOffsetWithinChapter({
        chapterLen: 1000,
        location: { index: 0, cfi: "x" },
        scroll: { scrollTop: 0, scrollHeight: 2000, clientHeight: 500 },
        fromCfi: 420,
      }),
    ).toBe(420);
  });

  it("reports chapterLen at end when content fits one screen", () => {
    expect(
      charOffsetWithinChapter({
        chapterLen: 800,
        location: { index: 0, cfi: "x" },
        scroll: { scrollTop: 0, scrollHeight: 500, clientHeight: 500 },
        atEnd: true,
      }),
    ).toBe(800);
  });
});

describe("charOffsetFromContents / countReaderChars", () => {
  it("counts code points after whitespace collapse", () => {
    expect(countReaderChars("  hello   world  ")).toBe(11);
  });

  it("measures text before a CFI range in the chapter body", () => {
    document.body.innerHTML = `<div id="chapter"><p>Hello world</p><p id="here">More text</p></div>`;
    const chapter = document.getElementById("chapter")!;
    const here = document.getElementById("here")!;
    const range = document.createRange();
    range.setStart(here.firstChild!, 0);
    range.collapse(true);
    const offset = charOffsetFromContents({
      contents: {
        document,
        content: chapter,
        range: () => range,
      },
      cfi: "fake",
      chapterLen: 100,
    });
    // "Hello world" → 11 chars after normalize
    expect(offset).toBe(11);
  });

  it("scrollRatioForCharOffset clamps", () => {
    expect(scrollRatioForCharOffset(50, 100)).toBe(0.5);
    expect(scrollRatioForCharOffset(-1, 100)).toBe(0);
    expect(scrollRatioForCharOffset(200, 100)).toBe(1);
  });
});

describe("findScrollableElement", () => {
  it("finds an overflow:auto child with real scroll range", async () => {
    const { findScrollableElement } = await import("@/components/reader/epub-char-offset");
    document.body.innerHTML = `
      <div id="root" style="height:200px;overflow:hidden">
        <div id="inner" style="height:200px;overflow:auto">
          <div style="height:2000px">long</div>
        </div>
      </div>
    `;
    const inner = document.getElementById("inner") as HTMLElement;
    Object.defineProperties(inner, {
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 200, configurable: true },
    });
    // happy-dom may not compute overflow from style attr — set explicitly
    inner.style.overflowY = "auto";
    const found = findScrollableElement(document.getElementById("root"));
    expect(found).toBe(inner);
  });
});

describe("readEpubScrollMetrics", () => {
  it("reads scroll from .epub-container (scrolled-doc owner)", () => {
    document.body.innerHTML = `<div id="host"><div class="epub-container"></div></div>`;
    const container = document.querySelector(".epub-container") as HTMLElement;
    Object.defineProperties(container, {
      scrollTop: { value: 400, configurable: true },
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 500, configurable: true },
    });
    const metrics = readEpubScrollMetrics(document.getElementById("host"));
    expect(metrics).toEqual({
      scrollTop: 400,
      scrollHeight: 2000,
      clientHeight: 500,
    });
  });

  it("prefers manager container when provided", () => {
    document.body.innerHTML = `<div id="host"><div class="epub-container"></div></div>`;
    const decoy = document.querySelector(".epub-container") as HTMLElement;
    Object.defineProperties(decoy, {
      scrollTop: { value: 0, configurable: true },
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 500, configurable: true },
    });
    const manager = document.createElement("div");
    Object.defineProperties(manager, {
      scrollTop: { value: 800, configurable: true },
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 500, configurable: true },
    });
    const metrics = readEpubScrollMetrics(document.getElementById("host"), null, manager);
    expect(metrics?.scrollTop).toBe(800);
  });

  it("readScrollMetrics works on a plain element", () => {
    const el = document.createElement("div");
    Object.defineProperties(el, {
      scrollTop: { value: 120, configurable: true },
      scrollHeight: { value: 900, configurable: true },
      clientHeight: { value: 300, configurable: true },
    });
    expect(readScrollMetrics(el)).toEqual({
      scrollTop: 120,
      scrollHeight: 900,
      clientHeight: 300,
    });
  });
});
