import type { BookFormat } from "../limits.js";

/**
 * Detect the real file type from its first bytes ("magic bytes") — never trust the extension (D032).
 *   PDF  → starts with "%PDF-" (we allow a little junk before it, as many readers do)
 *   EPUB → a ZIP ("PK\x03\x04"); the EPUB parser checks the rest
 */
export function detectFormat(bytes: Uint8Array): BookFormat | null {
  if (isPdf(bytes)) {return "pdf";}
  if (isZip(bytes)) {return "epub";}
  return null;
}

function isPdf(bytes: Uint8Array): boolean {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  return head.includes("%PDF-");
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

export type CoverImageType = { ext: "jpg" | "png" | "webp"; mime: "image/jpeg" | "image/png" | "image/webp" };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Uploaded covers must really be JPEG, PNG or WebP — sniffed from the bytes, never the client's type (D112). */
export function detectCoverImage(bytes: Uint8Array): CoverImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: "jpg", mime: "image/jpeg" };
  }
  if (bytes.length >= 8 && PNG_SIGNATURE.every((value, index) => bytes[index] === value)) {
    return { ext: "png", mime: "image/png" };
  }
  const latin = new TextDecoder("latin1");
  if (bytes.length >= 12 && latin.decode(bytes.subarray(0, 4)) === "RIFF" && latin.decode(bytes.subarray(8, 12)) === "WEBP") {
    return { ext: "webp", mime: "image/webp" };
  }
  return null;
}
