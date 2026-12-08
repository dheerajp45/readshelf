import { describe, expect, it, vi } from "vitest";
import {
  applyEpubCharOffsetScroll,
  displayEpubWithFallback,
  hostHasEpubContent,
  isUsableReaderSize,
} from "@/components/reader/epub-open";

describe("isUsableReaderSize", () => {
  it("rejects tiny flex-first-frame sizes", () => {
    expect(isUsableReaderSize({ width: 900, height: 0 })).toBe(false);
    expect(isUsableReaderSize({ width: 900, height: 40 })).toBe(false);
    expect(isUsableReaderSize({ width: 900, height: 400 })).toBe(true);
  });
});

describe("hostHasEpubContent", () => {
  it("is false for an empty epub-container (issue #1384 shape)", () => {
    document.body.innerHTML = `<div id="host"><div class="epub-container"></div></div>`;
    expect(hostHasEpubContent(document.getElementById("host")!)).toBe(false);
  });
});

describe("displayEpubWithFallback", () => {
  it("uses CFI when display succeeds and content is present", async () => {
    const display = vi.fn(async () => undefined);
    const path = await displayEpubWithFallback({
      display,
      hasContent: () => true,
      resolveSpineHref: () => "chap.xhtml",
      cfi: "epubcfi(/6/2)",
      spineIndex: 0,
    });
    expect(path).toBe("cfi");
    expect(display).toHaveBeenCalledWith("epubcfi(/6/2)");
  });

  it("falls back to spine when CFI paints empty", async () => {
    const display = vi.fn(async (target?: string) => {
      if (target?.startsWith("epubcfi")) {return;}
    });
    let attempt = 0;
    const path = await displayEpubWithFallback({
      display,
      hasContent: () => {
        attempt += 1;
        return attempt > 1; // empty after CFI, ok after spine
      },
      resolveSpineHref: (i) => `spine-${i}.xhtml`,
      cfi: "epubcfi(/6/2)",
      spineIndex: 2,
    });
    expect(path).toBe("spine");
    expect(display).toHaveBeenCalledWith("spine-2.xhtml");
  });

  it("falls back to start when CFI and spine fail", async () => {
    const display = vi.fn(async (target?: string) => {
      if (target) {throw new Error("bad");}
    });
    const path = await displayEpubWithFallback({
      display,
      resolveSpineHref: () => "x.xhtml",
      cfi: "epubcfi(/6/2)",
      spineIndex: 0,
    });
    expect(path).toBe("start");
    expect(display.mock.calls.at(-1)).toEqual([]);
  });
});

describe("applyEpubCharOffsetScroll", () => {
  it("sets scrollTop from charOffset ratio", () => {
    const el = document.createElement("div");
    Object.defineProperties(el, {
      scrollTop: { value: 0, writable: true, configurable: true },
      scrollHeight: { value: 2000, configurable: true },
      clientHeight: { value: 500, configurable: true },
    });
    expect(
      applyEpubCharOffsetScroll({ container: el, charOffset: 500, chapterLen: 1000 }),
    ).toBe(true);
    expect(el.scrollTop).toBe(750);
  });
});
