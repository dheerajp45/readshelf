import { describe, expect, it } from "vitest";
import { countXhtmlChars, decodeEntities, normalizeAndCount } from "../src/services/extract/text.js";

describe("character-count rule (D084, P009)", () => {
  it("collapses whitespace and trims", () => {
    expect(normalizeAndCount("  Hello \n\t  world  ")).toBe("Hello world".length);
  });

  it("treats non-breaking spaces as whitespace", () => {
    expect(normalizeAndCount("a  b")).toBe(3);
  });

  it("counts code points, not UTF-16 units", () => {
    expect(normalizeAndCount("📚ab")).toBe(3);
    expect(normalizeAndCount("नमस्ते")).toBe([..."नमस्ते"].length);
  });

  it("decodes named and numeric entities", () => {
    expect(decodeEntities("Tom &amp; Jerry &#8212; &#x2019;s &unknown;")).toBe("Tom & Jerry — ’s &unknown;");
  });

  it("ignores head, script, style and tags", () => {
    const xhtml = `<?xml version="1.0"?>
      <html><head><title>Chapter 1</title><style>p{color:red}</style></head>
      <body><h1>One</h1><p>It was a <em>dark</em> night.</p><script>var x = 1;</script></body></html>`;
    expect(countXhtmlChars(xhtml)).toBe("One It was a dark night.".length);
  });
});
