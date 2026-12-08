import { XMLParser } from "fast-xml-parser";
import { unzipSync } from "fflate";
import { ExtractError } from "./errors.js";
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
  const files = unzipSafely(bytes);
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

  return { title, author, spineCharCounts, totalChars };
}

function unzipSafely(bytes: Uint8Array): Record<string, Uint8Array> {
  let totalSize = 0;
  let entries = 0;
  try {
    return unzipSync(bytes, {
      filter: (file) => {
        entries++;
        totalSize += file.originalSize;
        if (entries > MAX_ENTRIES || totalSize > MAX_UNCOMPRESSED_BYTES) {
          throw new ExtractError("FILE_TOO_COMPLEX", "This EPUB is too large once unpacked.");
        }
        return true;
      },
    });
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
