import { describe, expect, it } from "vitest";
import { ChapterTextIndex, countReaderChars } from "@/components/reader/epub-char-offset";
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

  it.each([
    "<p>one</p><p>two</p>",
    "<p>wo<em>rd</em>s and <b>bold</b>, then <br/>a break</p>",
    "<h1> Title </h1>\n\n<p>\n text&#160;here &#x1F680; </p>",
    "<p>before</p><script>var hidden = 1;</script><style>p{}</style><p>after</p>",
    "<p>a<!-- note -->b</p>",
    "<table><tr><td>1</td><td>2</td></tr></table>",
    "<p></p>",
  ])("counts the live chapter like the server counts %j", (body) => {
    const xhtml = `<html><head><title>Not counted</title></head><body>${body}</body></html>`;
    const page = new DOMParser().parseFromString(xhtml, "text/html");
    expect(new ChapterTextIndex(page.body).total).toBe(countXhtmlChars(xhtml));
  });
});
