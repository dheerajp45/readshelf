import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { extractEpub } from "../src/services/extract/epub.js";
import { ExtractError } from "../src/services/extract/errors.js";
import { detectFormat } from "../src/services/extract/magic.js";

const container = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>A Small Book</dc:title>
    <dc:creator id="a1">Jane Writer</dc:creator>
  </metadata>
  <manifest>
    <item id="c1" href="Text/ch%201.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="Text/ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>`;

const chapter = (text: string) =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body><p>${text}</p></body></html>`;

function buildEpub(extra: Record<string, string> = {}): Uint8Array {
  const files: Record<string, Uint8Array> = {
    mimetype: strToU8("application/epub+zip"),
    "META-INF/container.xml": strToU8(container),
    "OEBPS/content.opf": strToU8(opf),
    "OEBPS/Text/ch 1.xhtml": strToU8(chapter("Hello world")),
    "OEBPS/Text/ch2.xhtml": strToU8(chapter("Second &amp; last")),
  };
  for (const [path, content] of Object.entries(extra)) {files[path] = strToU8(content);}
  return zipSync(files);
}

describe("extractEpub", () => {
  it("is detected as an EPUB by magic bytes", () => {
    expect(detectFormat(buildEpub())).toBe("epub");
  });

  it("reads title, author and per-chapter character counts", () => {
    const info = extractEpub(buildEpub());
    expect(info.title).toBe("A Small Book");
    expect(info.author).toBe("Jane Writer");
    expect(info.spineCharCounts).toEqual(["Hello world".length, "Second & last".length]);
    expect(info.totalChars).toBe(info.spineCharCounts.reduce((a, b) => a + b, 0));
  });

  it("allows font obfuscation (not DRM)", () => {
    const encryption = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
      <enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/></enc:EncryptedData>
    </encryption>`;
    expect(() => extractEpub(buildEpub({ "META-INF/encryption.xml": encryption }))).not.toThrow();
  });

  it("rejects DRM-encrypted content (D035)", () => {
    const encryption = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
      <enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></enc:EncryptedData>
    </encryption>`;
    expect(() => extractEpub(buildEpub({ "META-INF/encryption.xml": encryption }))).toThrowError(
      expect.objectContaining({ reason: "FILE_ENCRYPTED" }),
    );
  });

  it("rejects Adobe DRM rights files", () => {
    expect(() => extractEpub(buildEpub({ "META-INF/rights.xml": "<rights/>" }))).toThrow(ExtractError);
  });

  it("rejects damaged zips", () => {
    const broken = buildEpub().slice(0, 50);
    expect(() => extractEpub(broken)).toThrowError(expect.objectContaining({ reason: "FILE_UNREADABLE" }));
  });
});


describe("EPUB covers", () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1]);
  function fixture(metadata: string, properties: string, image: Uint8Array) {
    return zipSync({
      "META-INF/container.xml": strToU8(container),
      "OEBPS/content.opf": strToU8(opf.replace("</metadata>", `${metadata}</metadata>`).replace("</manifest>", `<item id="cover" href="cover.png" ${properties}/></manifest>`)),
      "OEBPS/Text/ch 1.xhtml": strToU8(chapter("Hello")),
      "OEBPS/Text/ch2.xhtml": strToU8(chapter("World")),
      "OEBPS/cover.png": image,
    });
  }
  it("finds EPUB3 cover-image", () => {
    expect(extractEpub(fixture("", 'properties="nav cover-image"', png)).cover?.ext).toBe("png");
  });
  it("finds EPUB2 cover metadata", () => {
    expect(extractEpub(fixture('<meta name="cover" content="cover"/>', "", png)).cover?.ext).toBe("png");
  });
  it("returns no cover when missing", () => { expect(extractEpub(buildEpub()).cover).toBeNull(); });
  it("rejects non-image and oversized covers", () => {
    expect(extractEpub(fixture("", 'properties="cover-image"', strToU8("not an image"))).cover).toBeNull();
    expect(extractEpub(fixture("", 'properties="cover-image"', new Uint8Array(2 * 1024 * 1024 + 1))).cover).toBeNull();
  });
  it("rejects a padded cover that unpacks far beyond its stored size", () => {
    const padded = new Uint8Array(1024 * 1024);
    padded.set(png);
    expect(extractEpub(fixture("", 'properties="cover-image"', padded)).cover).toBeNull();
  });
});
