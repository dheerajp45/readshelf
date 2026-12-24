/* eslint-disable no-console -- cover failures must be logged without failing uploads */
import { XMLParser } from "fast-xml-parser";
import { unzipSync } from "fflate";
import { ExtractError } from "./errors.js";
import { MAX_COVER_BYTES, MAX_COVER_UNPACK_RATIO } from "../limits.js";
import { countXhtmlChars } from "./text.js";

/**
 * Server-side EPUB inspection at finalize (D034, D035, D084):
 *   - refuse DRM-locked books
 *   - read title/author
 *   - count text characters per spine item (chapter, in reading order) → honest % on every device
 */
export type EpubInfo = {
  title: string | null;
  author: string | null;
  spineCharCounts: Array<number>;
  totalChars: number;
  cover: { bytes: Uint8Array; ext: string; mime: string } | null;
};

const MAX_UNCOMPRESSED_BYTES = 300 * 1024 * 1024; // zip-bomb guard
const MAX_ENTRIES = 10_000;

/** Font obfuscation uses encryption.xml too, but it is not DRM — the text stays readable. */
const FONT_OBFUSCATION_ALGORITHMS = new Set([
  "http://www.idpf.org/2008/embedding",
  "http://ns.adobe.com/pdf/enc#RC",
]);

const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  removeNSPrefix: true,
  isArray: (name) => ["item", "itemref", "rootfile", "EncryptedData", "creator", "title"].includes(name),
});

export function extractEpub(bytes: Uint8Array): EpubInfo {
  const { files, packedSizes } = unzipSafely(bytes);
  const readText = (path: string): string | null => {
    const entry = files[path];
    return entry ? new TextDecoder("utf-8").decode(entry) : null;
  };

  // 1. Where is the package (OPF) file?
  const containerXml = readText("META-INF/container.xml");
  if (!containerXml) {throw new ExtractError("FILE_UNREADABLE", "This EPUB is missing META-INF/container.xml.");}
  const container = xml.parse(containerXml);
  const rootfiles: Array<{ "full-path"?: string }> = container?.container?.rootfiles?.rootfile ?? [];
  const opfPath = rootfiles.find((r) => r["full-path"])?.["full-path"];
  if (!opfPath) {throw new ExtractError("FILE_UNREADABLE", "This EPUB doesn't say where its contents are.");}

  // 2. DRM check (D035)
  if (files["META-INF/rights.xml"]) {
    throw new ExtractError("FILE_ENCRYPTED", "This EPUB is DRM-protected, so it can't be read here.");
  }
  const encryptionXml = readText("META-INF/encryption.xml");
  if (encryptionXml && hasRealEncryption(encryptionXml)) {
    throw new ExtractError("FILE_ENCRYPTED", "This EPUB is encrypted (DRM), so it can't be read here.");
  }

  // 3. Package file: metadata, manifest, spine
  const opfXml = readText(opfPath);
  if (!opfXml) {throw new ExtractError("FILE_UNREADABLE", "This EPUB's package file is missing.");}
  const pkg = xml.parse(opfXml)?.package;
  if (!pkg) {throw new ExtractError("FILE_UNREADABLE", "This EPUB's package file can't be read.");}

  const title = firstText(pkg.metadata?.title);
  const author = firstText(pkg.metadata?.creator);

  const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1) : "";
  const manifest = new Map<string, string>();
  for (const item of (pkg.manifest?.item ?? []) as Array<{ id?: string; href?: string }>) {
    if (item.id && item.href) {manifest.set(item.id, resolvePath(baseDir, item.href));}
  }

  const spine = (pkg.spine?.itemref ?? []) as Array<{ idref?: string }>;
  if (spine.length === 0) {throw new ExtractError("FILE_UNREADABLE", "This EPUB has no chapters.");}

  // 4. Count characters per spine item (D084)
  const spineCharCounts = spine.map((ref) => {
    const path = ref.idref ? manifest.get(ref.idref) : undefined;
    const content = path ? readText(path) : null;
    if (content === null) {
      throw new ExtractError("FILE_UNREADABLE", "A chapter listed in this EPUB is missing.");
    }
    return countXhtmlChars(content);
  });

  const totalChars = spineCharCounts.reduce((sum, n) => sum + n, 0);
  if (totalChars === 0) {
    throw new ExtractError("FILE_UNREADABLE", "This EPUB has no readable text (image-only books aren't supported yet).");
  }

  let cover: EpubInfo["cover"] = null;
  try {
    const items = (pkg.manifest?.item ?? []) as Array<{ id?: string; href?: string; properties?: string }>;
    const rawMeta = pkg.metadata?.meta;
    const metas = Array.isArray(rawMeta) ? rawMeta : rawMeta ? [rawMeta] : [];
    const coverId = metas.find((meta: { name?: string }) => meta.name === "cover")?.content;
    const item = items.find((entry) => String(entry.properties ?? "").split(/\s+/).includes("cover-image")) ?? items.find((entry) => entry.id === coverId && coverId);
    const coverPath = item?.href ? resolvePath(baseDir, item.href) : "";
    const data = files[coverPath];
    if (data && data.length <= MAX_COVER_BYTES && data.length <= (packedSizes.get(coverPath) ?? 0) * MAX_COVER_UNPACK_RATIO) {
      const b = data;
      const type = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? ["jpg", "image/jpeg"] :
        b.length >= 8 && [137,80,78,71,13,10,26,10].every((v, i) => b[i] === v) ? ["png", "image/png"] :
        new TextDecoder().decode(b.slice(0, 6)).match(/^GIF8[79]a$/) ? ["gif", "image/gif"] :
        new TextDecoder().decode(b.slice(0, 4)) === "RIFF" && new TextDecoder().decode(b.slice(8, 12)) === "WEBP" ? ["webp", "image/webp"] : null;
      if (type) {cover = { bytes: data, ext: type[0]!, mime: type[1]! };}
    }
  } catch (error) { console.warn("[epub] cover extraction failed", error); }
  return { title, author, spineCharCounts, totalChars, cover };
}

function unzipSafely(bytes: Uint8Array): { files: Record<string, Uint8Array>; packedSizes: Map<string, number> } {
  const packedSizes = new Map<string, number>();
  let totalSize = 0;
  let entries = 0;
  try {
    const files = unzipSync(bytes, {
      filter: (file) => {
        packedSizes.set(file.name, file.size);
        entries++;
        totalSize += file.originalSize;
        if (entries > MAX_ENTRIES || totalSize > MAX_UNCOMPRESSED_BYTES) {
          throw new ExtractError("FILE_TOO_COMPLEX", "This EPUB is too large once unpacked.");
        }
        return true;
      },
    });
    return { files, packedSizes };
  } catch (error) {
    if (error instanceof ExtractError) {throw error;}
    throw new ExtractError("FILE_UNREADABLE", "This EPUB file is damaged and can't be opened.");
  }
}

function hasRealEncryption(encryptionXml: string): boolean {
  const parsed = xml.parse(encryptionXml);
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
