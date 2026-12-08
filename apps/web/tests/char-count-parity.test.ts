import { describe, expect, it } from "vitest";
import { countReaderChars } from "@/components/reader/epub-char-offset";
import { countXhtmlChars, normalizeAndCount } from "../../api/src/services/extract/text";

/**
 * D084: the server counts a chapter's length and the browser counts the offset
 * inside it. Both must apply the same whitespace / code-point rule or progress
 * drifts. The two apps can't share one module, so this test is the contract:
 * if either implementation changes, it fails here first.
 */
describe("char-count rule parity (server ↔ browser)", () => {
  const texts = [
    "",
    "Hello world",
    "  many   spaces\n\tand\r\nnewlines  ",
    "non\u00A0breaking\u00A0space",
    "emoji 🚀 and 中文",
  ];

  it.each(texts)("counts %j the same on both sides", (text) => {
    expect(countReaderChars(text)).toBe(normalizeAndCount(text));
  });

  it("counts an XHTML chapter like its visible text", () => {
    const xhtml =
      "<head><title>T</title></head><body><p>Hello <em>world</em> &amp; more</p></body>";
    expect(countXhtmlChars(xhtml)).toBe(countReaderChars("Hello world & more"));
  });
});
