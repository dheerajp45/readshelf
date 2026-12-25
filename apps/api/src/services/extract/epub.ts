/* eslint-disable no-console -- cover failures must be logged without failing uploads */
import { XMLParser } from "fast-xml-parser";
import { MAX_COVER_BYTES, MAX_COVER_UNPACK_RATIO } from "./cover-limits.js";
import { ExtractError } from "./errors.js";
import { detectCoverImage } from "./magic.js";
import { countXhtmlBytes } from "./text.js";
import { ZipReader } from "./zip.js";

/**
 * Server-side EPUB inspection at finalize (D034, D035, D084):
 *   - refuse DRM-locked books
 *   - read title/author
 *   - count text characters per spine item (chapter, in reading order) → honest % on every device
 *
 * Runs in the worker (run.ts). Only the files needed are unpacked, one chapter at a time.
 */
export type EpubInfo = {
  title: string | null;
  author: string | null;
  spineCharCounts: Array<number>;
  totalChars: number;
  cover: { bytes: Uint8Array; ext: string; mime: string } | null;
};

const MAX_CHAPTER_BYTES = 10 * 1024 * 1024;
const MAX_PACKAGE_BYTES = 4 * 1024 * 1024; // container, encryption and package files
const MAX_ITEMS = 10_000; // manifest and spine, each
const MAX_XML_TAGS = 50_000; // per package file; every tag costs memory once parsed

/** Font obfuscation uses encryption.xml too, but it is not DRM — the text stays readable. */
const FONT_OBFUSCATION_ALGORITHMS = new Set([
  "http://www.idpf.org/2008/embedding",
  "http://ns.adobe.com/pdf/enc#RC",
]);

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  removeNSPrefix: true,
  parseTagValue: false, // keep a title like "1984" as text
  maxNestedTags: 50,
  processEntities: { enabled: true, maxEntityCount: 20, maxEntitySize: 1000, maxExpandedLength: 100_000 },
  isArray: (name) => ["item", "itemref", "rootfile", "EncryptedData", "creator", "title"].includes(name),
});

export function extractEpub(bytes: Uint8Array): EpubInfo {
  const zip = new ZipReader(bytes);
  const readText = (path: string): string | null => {
    const entry = zip.read(path, MAX_PACKAGE_BYTES);
    return entry ? new TextDecoder("utf-8").decode(entry) : null;
  };

  // 1. Where is the package (OPF) file?
  const containerXml = readText("META-INF/container.xml");
  if (!containerXml) {throw new ExtractError("FILE_UNREADABLE", "This EPUB is missing META-INF/container.xml.");}
  const container = parseXml(containerXml);
  const rootfiles: Array<{ "full-path"?: string }> = container?.container?.rootfiles?.rootfile ?? [];
  const opfPath = rootfiles.find((r) => r["full-path"])?.["full-path"];
  if (!opfPath) {throw new ExtractError("FILE_UNREADABLE", "This EPUB doesn't say where its contents are.");}

  // 2. DRM check (D035)
  if (zip.has("META-INF/rights.xml")) {
    throw new ExtractError("FILE_ENCRYPTED", "This EPUB is DRM-protected, so it can't be read here.");
  }
  const encryptionXml = readText("META-INF/encryption.xml");
  if (encryptionXml && hasRealEncryption(encryptionXml)) {
    throw new ExtractError("FILE_ENCRYPTED", "This EPUB is encrypted (DRM), so it can't be read here.");
  }

  // 3. Package file: metadata, manifest, spine
  const opfXml = readText(opfPath);
  if (!opfXml) {throw new ExtractError("FILE_UNREADABLE", "This EPUB's package file is missing.");}
  const pkg = parseXml(opfXml)?.package;
  if (!pkg) {throw new ExtractError("FILE_UNREADABLE", "This EPUB's package file can't be read.");}

  const title = firstText(pkg.metadata?.title);
  const author = firstText(pkg.metadata?.creator);

  const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  const items = (pkg.manifest?.item ?? []) as Array<{ id?: string; href?: string; properties?: string }>;
  const spine = (pkg.spine?.itemref ?? []) as Array<{ idref?: string }>;
  if (items.length > MAX_ITEMS || spine.length > MAX_ITEMS) {
    throw new ExtractError("FILE_TOO_COMPLEX", "This EPUB lists too many files.");
  }
  if (spine.length === 0) {throw new ExtractError("FILE_UNREADABLE", "This EPUB has no chapters.");}
  const manifest = new Map<string, string>();
  for (const item of items) {
    if (item.id && item.href) {manifest.set(item.id, resolvePath(baseDir, item.href));}
  }

  // 4. Count characters per spine item (D084)
  const countByPath = new Map<string, number>(); // the spine may list one file many times
  const spineCharCounts = spine.map((ref) => {
    const path = ref.idref ? manifest.get(ref.idref) : undefined;
    const known = path === undefined ? undefined : countByPath.get(path);
    if (known !== undefined) {return known;}
    const content = path ? zip.read(path, MAX_CHAPTER_BYTES) : null;
    if (path === undefined || content === null) {
      throw new ExtractError("FILE_UNREADABLE", "This EPUB is incomplete: a chapter it lists is missing from the file.");
    }
    const count = countXhtmlBytes(content);
    countByPath.set(path, count);
    return count;
  });

  const totalChars = spineCharCounts.reduce((sum, n) => sum + n, 0);
  if (totalChars === 0) {
    throw new ExtractError("FILE_UNREADABLE", "This EPUB has no readable text (image-only books aren't supported yet).");
  }

  let cover: EpubInfo["cover"] = null;
  try {
    const rawMeta = pkg.metadata?.meta;
    const metas = Array.isArray(rawMeta) ? rawMeta : rawMeta ? [rawMeta] : [];
    const coverId = metas.find((meta: { name?: string }) => meta.name === "cover")?.content;
    const item = items.find((entry) => String(entry.properties ?? "").split(/\s+/).includes("cover-image")) ?? items.find((entry) => entry.id === coverId && coverId);
    const coverPath = item?.href ? resolvePath(baseDir, item.href) : "";
    const limit = Math.min(MAX_COVER_BYTES, zip.packedSize(coverPath) * MAX_COVER_UNPACK_RATIO);
    const data = limit > 0 ? zip.read(coverPath, limit) : null;
    const type = data ? coverType(data) : null;
    if (data && type) {cover = { bytes: new Uint8Array(data), ...type };} // a copy: `data` may be a view of the whole file
  } catch (error) {
    // Too big or damaged covers are simply left out
    if (!(error instanceof ExtractError)) {console.warn("[epub] cover extraction failed", error);}
  }
  return { title, author, spineCharCounts, totalChars, cover };
}

// oxlint-disable-next-line typescript/no-explicit-any -- untyped XML: every field is checked where it is read
function parseXml(text: string): any {
  let tags = 0;
  for (let at = text.indexOf("<"); at !== -1; at = text.indexOf("<", at + 1)) {
    if (++tags > MAX_XML_TAGS) {throw new ExtractError("FILE_TOO_COMPLEX", "This EPUB's package files are too complex.");}
  }
  try {
    // oxlint-disable-next-line typescript/no-unsafe-return
    return xml.parse(text);
  } catch {
    throw new ExtractError("FILE_UNREADABLE", "This EPUB's package files can't be read.");
  }
}

function coverType(bytes: Uint8Array): { ext: string; mime: string } | null {
  const isGif = /^GIF8[79]a$/.test(new TextDecoder("latin1").decode(bytes.subarray(0, 6)));
  return isGif ? { ext: "gif", mime: "image/gif" } : detectCoverImage(bytes);
}

function hasRealEncryption(encryptionXml: string): boolean {
  const parsed = parseXml(encryptionXml);
  const items: Array<{ EncryptionMethod?: { Algorithm?: string } }> = parsed?.encryption?.EncryptedData ?? [];
  return items.some((item) => {
    const algorithm = item.EncryptionMethod?.Algorithm;
    return !algorithm || !FONT_OBFUSCATION_ALGORITHMS.has(algorithm);
  });
}

/** dc:title / dc:creator can be a string, an object with #text, or an array of those. */
function firstText(value: unknown): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  const text =
    typeof first === "string"
      ? first
      : typeof first === "object" && first !== null && "#text" in first
        ? String((first as { "#text": unknown })["#text"])
        : null;
  const trimmed = text?.replaceAll(/\s+/g, " ").trim();
  return trimmed ? trimmed.slice(0, 300) : null;
}

/** Resolve "../Text/ch1.xhtml" against the OPF folder; strip #fragments; decode %20 etc. */
function resolvePath(baseDir: string, href: string): string {
  const clean = decodeURIComponentSafe(href.split("#")[0] ?? "");
  const parts = (baseDir + clean).split("/");
  const out: Array<string> = [];
  for (const part of parts) {
    if (part === "" || part === ".") {continue;}
    if (part === "..") {out.pop();}
    else {out.push(part);}
  }
  return out.join("/");
}

function decodeURIComponentSafe(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
