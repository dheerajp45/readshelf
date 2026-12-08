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
