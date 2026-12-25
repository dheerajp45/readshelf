import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { strToU8, unzipSync, zipSync } from "fflate";
import { extractEpub } from "../src/services/extract/epub.js";
import { extractPdf } from "../src/services/extract/pdf.js";
import { countXhtmlBytes, countXhtmlChars } from "../src/services/extract/text.js";

/** Small files built to cost a lot (finding B4). Time limits are generous: shared machines are slow. */
const MB = 1024 * 1024;
const SLOW = 20_000;
const container = '<container><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>';
const opf = (manifest: string, spine: string, metadata = "") =>
  `<package><metadata>${metadata}</metadata><manifest>${manifest}</manifest><spine>${spine}</spine></package>`;
const oneChapter = opf('<item id="a" href="a.xhtml"/>', '<itemref idref="a"/>');

function epub(files: Record<string, string | Uint8Array>): Uint8Array {
  const all = { "META-INF/container.xml": container, "c.opf": oneChapter, "a.xhtml": "<body>Hi</body>", ...files };
  return zipSync(Object.fromEntries(Object.entries(all).map(([name, data]) => [name, typeof data === "string" ? strToU8(data) : data])));
}

function elapsed(work: () => unknown): number {
  const start = performance.now();
  work();
  return performance.now() - start;
}

const refused = (reason: string) => expect.objectContaining({ name: "ExtractError", reason }) as Error;

/** Overwrite the declared unpacked size of every entry in the ZIP directory. */
function lieAboutSizes(zip: Uint8Array, size: number): Uint8Array {
  const b = Buffer.from(zip);
  for (let at = b.indexOf("PK\u0001\u0002"); at !== -1; at = b.indexOf("PK\u0001\u0002", at + 4)) {b.writeUInt32LE(size, at + 24);}
  return new Uint8Array(b);
}

describe("text counting stays linear", () => {
  const n = 400_000;
  it.each([
    ["unclosed <head", "<head".repeat(n)],
    ["unclosed <script", "<script".repeat(n)],
    ["unclosed <style", "<style".repeat(n)],
    ["unclosed comments", "<!--".repeat(n)],
    ["unclosed CDATA", "<![CDATA[".repeat(n)],
    ["lone <", "<".repeat(n * 4)],
    ["empty tags", "<>".repeat(n * 2)],
    ["lone &", "&".repeat(n * 4)],
    ["endless entity name", `&${"a".repeat(n * 4)}`],
    ["endless numeric entity", `&#${"9".repeat(n * 4)};`],
    ["spaces", `a${" ".repeat(n * 4)}b`],
  ])("%s", (_name, chapter) => {
    const bytes = strToU8(chapter);
    expect(elapsed(() => countXhtmlBytes(bytes))).toBeLessThan(5000);
  }, SLOW);
});

describe("counting rule v1 keeps its results", () => {
  // Expected values come from the original regex version: saved reading places depend on them.
  it.each([
    ["<html><head><title>T</title></head><body><header>Top</header><p>One</p></body></html>", 7],
    ["<HEAD>x</HEAD>a<SCRIPT>b</script>c<Style>d</STYLE>e", 5],
    ["a<!-- <p>no</p> -->b<!---->c", 5],
    ["a<![CDATA[ b & c ]]>d", 9],
    ["x < y and z", 11],
    ["a <> b", 6],
    ["Tom &amp; Jerry&nbsp;&#8212; &unknown; &#x1F4DA;", 25],
    ["&#xD83D;&#xDCDA;", 1],
    ["  \u00A0lead \u2003 trail\uFEFF ", 10],
    ["never closed <p", 15],
    ["<head>never closed", 12],
    ["", 0],
  ])("%s", (chapter, count) => {
    expect(countXhtmlChars(chapter)).toBe(count);
    expect(countXhtmlBytes(strToU8(chapter))).toBe(count);
  });

  it("handles characters split between decoding chunks", () => {
    const text = `${"a".repeat(65_535)}📚é—${"b".repeat(65_530)}नमस्ते`;
    expect(countXhtmlBytes(strToU8(text))).toBe(Array.from(text).length);
  });
});

describe("hostile EPUBs", () => {
  it("reads the 637-byte file that used to block for seconds", () => {
    const file = epub({ "a.xhtml": `<body>hi</body>${"<head".repeat(20_480)}` });
    expect(file.length).toBeLessThan(2000);
    expect(elapsed(() => extractEpub(file))).toBeLessThan(5000);
  }, SLOW);

  it("refuses a chapter that unpacks to 60 MB, even when the ZIP lies about its size", () => {
    const bomb = epub({ "a.xhtml": new Uint8Array(60 * MB).fill(97) });
    expect(() => extractEpub(bomb)).toThrowError(refused("FILE_TOO_COMPLEX"));
    expect(() => extractEpub(lieAboutSizes(bomb, 100))).toThrowError(refused("FILE_TOO_COMPLEX"));
  }, SLOW);

  it("refuses many chapters that only together are too big", () => {
    const ids = Array.from({ length: 7 }, (_, i) => i);
    const file = epub({ "c.opf": opf(ids.map((i) => `<item id="c${i}" href="${i}.xhtml"/>`).join(""), ids.map((i) => `<itemref idref="c${i}"/>`).join("")) });
    const chapter: [Uint8Array, { level: 0 }] = [new Uint8Array(9.5 * MB).fill(97), { level: 0 }]; // stored, so no ratio to notice
    const big = zipSync({ ...unzipSync(file), ...Object.fromEntries(ids.map((i) => [`${i}.xhtml`, chapter])) });
    expect(() => extractEpub(big)).toThrowError(refused("FILE_TOO_COMPLEX"));
  }, SLOW);

  it("reads a chapter listed 10,000 times only once", () => {
    const file = epub({
      "c.opf": opf('<item id="a" href="a.xhtml"/>', '<itemref idref="a"/>'.repeat(10_000)),
      "a.xhtml": `<body>${"word ".repeat(20_000)}</body>`,
    });
    let info: ReturnType<typeof extractEpub> | undefined;
    expect(elapsed(() => {info = extractEpub(file);})).toBeLessThan(5000);
    expect(info?.spineCharCounts).toHaveLength(10_000);
    expect(info?.totalChars).toBe(99_999 * 10_000);
  }, SLOW);

  it("refuses too many spine items and too many files", () => {
    expect(() => extractEpub(epub({ "c.opf": opf('<item id="a" href="a.xhtml"/>', '<itemref idref="a"/>'.repeat(10_001)) })))
      .toThrowError(refused("FILE_TOO_COMPLEX"));
    const many = Object.fromEntries(Array.from({ length: 10_001 }, (_, i) => [`f${i}`, "x"]));
    expect(() => extractEpub(epub(many))).toThrowError(refused("FILE_TOO_COMPLEX"));
  }, SLOW);

  it("ignores junk files it doesn't need", () => {
    const file = Buffer.from(epub({ "junk.bin": new Uint8Array(1000) }));
    const at = file.indexOf("junk.bin") + "junk.bin".length; // its packed data follows its name
    file.fill(0xff, at, at + 8);
    expect(extractEpub(new Uint8Array(file)).totalChars).toBe(2);
  });

  it.each([
    ["deep nesting", "<a>".repeat(40_000)],
    ["too many tags", `<package>${"<a b='1'/>".repeat(400_000)}</package>`],
    ["unclosed tags", "<a ".repeat(40_000)],
    ["unclosed quotes", `<a ${'b="'.repeat(40_000)}`],
    ["endless whitespace in a tag", `<a${" ".repeat(400_000)}`],
    ["unclosed comments", "<!--".repeat(40_000)],
    ["entity bomb", `<!DOCTYPE p [<!ENTITY e "${"x".repeat(900)}">]><package><metadata><title>${"&e;".repeat(100_000)}</title></metadata></package>`],
    ["too many entities", `<!DOCTYPE p [${Array.from({ length: 5000 }, (_, i) => `<!ENTITY e${i} "x">`).join("")}]><package/>`],
  ])("refuses a package file with %s", (_name, xml) => {
    const file = epub({ "c.opf": xml });
    expect(elapsed(() => {
      expect(() => extractEpub(file)).toThrowError(expect.objectContaining({ name: "ExtractError" }));
    })).toBeLessThan(10_000);
  }, SLOW);
});

describe("incomplete EPUBs (X4)", () => {
  it("accepts a missing contents (nav) file when every chapter exists", () => {
    const file = epub({ "c.opf": opf('<item id="nav" href="nav.xhtml" properties="nav"/><item id="a" href="a.xhtml"/>', '<itemref idref="a"/>') });
    expect(extractEpub(file).spineCharCounts).toEqual([2]);
  });

  it("refuses a missing chapter with a clear message", () => {
    const file = epub({ "c.opf": opf('<item id="a" href="a.xhtml"/><item id="b" href="b.xhtml"/>', '<itemref idref="a"/><itemref idref="b"/>') });
    expect(() => extractEpub(file)).toThrowError(/chapter it lists is missing/);
  });

  it('keeps a title made of digits, like "1984"', () => {
    const file = epub({ "c.opf": opf('<item id="a" href="a.xhtml"/>', '<itemref idref="a"/>', "<title>1984</title>") });
    expect(extractEpub(file).title).toBe("1984");
  });
});

/** A PDF whose objects are given as [dictionary, stream?]; object 1 is the catalog. */
function pdf(objects: Array<[string, Uint8Array?]>, trailer = ""): Uint8Array {
  const parts: Array<Buffer> = [];
  const offsets: Array<number> = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? Buffer.from(part, "latin1") : Buffer.from(part);
    parts.push(bytes);
    length += bytes.length;
  };
  add("%PDF-1.5\n");
  for (const [index, [dictionary, stream]] of objects.entries()) {
    offsets.push(length);
    add(`${index + 1} 0 obj\n${dictionary}\n`);
    if (stream) {
      add("stream\n");
      add(stream);
      add("\nendstream\n");
    }
    add("endobj\n");
  }
  const start = length;
  const rows = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  add(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${rows}trailer<</Size ${objects.length + 1}/Root 1 0 R${trailer}>>\nstartxref\n${start}\n%%EOF`);
  return new Uint8Array(Buffer.concat(parts));
}

const page: [string] = ["<</Type/Page/Parent 2 0 R/MediaBox[0 0 9 9]>>"];

describe("hostile PDFs", () => {
  it("skips metadata that unpacks to 20 MB", async () => {
    const packed = deflateSync(Buffer.alloc(20 * MB, 32));
    const file = pdf([
      ["<</Type/Catalog/Pages 2 0 R/Metadata 4 0 R>>"],
      ["<</Type/Pages/Kids[3 0 R]/Count 1>>"],
      page,
      [`<</Type/Metadata/Subtype/XML/Filter/FlateDecode/Length ${packed.length}>>`, packed],
      ["<</Title(Kept Title)>>"],
    ], "/Info 5 0 R");
    expect(file.length).toBeLessThan(25_000);
    const start = performance.now();
    await expect(extractPdf(file)).resolves.toEqual({ totalPages: 1, title: "Kept Title", author: null });
    expect(performance.now() - start).toBeLessThan(10_000);
  }, SLOW);

  it("refuses a page index that unpacks without end", async () => {
    const packed = deflateSync(Buffer.alloc(40 * MB));
    const body = `%PDF-1.5\n1 0 obj\n<</Type/XRef/Size 9/W[1 4 2]/Root 2 0 R/Filter/FlateDecode/Length ${packed.length}>>\nstream\n`;
    const file = Buffer.concat([Buffer.from(body, "latin1"), packed, Buffer.from("\nendstream\nendobj\nstartxref\n9\n%%EOF", "latin1")]);
    await expect(extractPdf(new Uint8Array(file))).rejects.toMatchObject({ name: "ExtractError" });
  }, SLOW);

  it("does not trust a huge page count", async () => {
    const file = pdf([["<</Type/Catalog/Pages 2 0 R>>"], ["<</Type/Pages/Kids[3 0 R]/Count 2000000000>>"], page]);
    const start = performance.now();
    await expect(extractPdf(file).then((info) => info.totalPages, (error: Error) => error.name)).resolves.toSatisfy(
      (result: unknown) => result === 1 || result === "ExtractError",
    );
    expect(performance.now() - start).toBeLessThan(10_000);
  }, SLOW);

  it("puts the global Uint8Array back", async () => {
    const before = globalThis.Uint8Array;
    await extractPdf(strToU8("%PDF-1.7\nnot a pdf")).catch(() => undefined);
    expect(globalThis.Uint8Array).toBe(before);
  });
});
