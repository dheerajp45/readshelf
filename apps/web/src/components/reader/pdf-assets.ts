/** Files pdf.js loads while reading, copied to /public by scripts/copy-pdf-assets.mjs. */
const PDF_ASSET_ROOT = "/pdfjs/";

/**
 * Without these, JPEG 2000 and JBIG2 scans, CJK text and PDFs that don't embed their fonts
 * can show blank. Pass them to every `getDocument` call in the browser.
 */
export function pdfAssetOptions(origin: string = window.location.origin) {
  const url = (folder: string) => new URL(`${PDF_ASSET_ROOT}${folder}/`, origin).href;
  return {
    wasmUrl: url("wasm"),
    cMapUrl: url("cmaps"),
    cMapPacked: true,
    standardFontDataUrl: url("standard_fonts"),
    iccUrl: url("iccs"),
  };
}
