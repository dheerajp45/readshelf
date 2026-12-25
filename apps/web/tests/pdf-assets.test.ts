// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pdfAssetOptions } from "@/components/reader/pdf-assets";

let target = "";

beforeAll(() => {
  target = mkdtempSync(path.join(tmpdir(), "readshelf-pdfjs-"));
  execFileSync(process.execPath, [
    path.resolve(__dirname, "../scripts/copy-pdf-assets.mjs"),
    target,
  ]);
});
afterAll(() => rmSync(target, { recursive: true, force: true }));

describe("pdf.js runtime files", () => {
  it("are copied under the folders the reader asks for", () => {
    const { wasmUrl, cMapUrl, standardFontDataUrl, iccUrl } =
      pdfAssetOptions("https://books.example");
    const files = {
      [wasmUrl]: ["openjpeg.wasm", "jbig2.wasm", "qcms_bg.wasm", "openjpeg_nowasm_fallback.js"],
      [cMapUrl]: ["90ms-RKSJ-H.bcmap", "UniGB-UCS2-H.bcmap"],
      [standardFontDataUrl]: ["FoxitSerif.pfb", "LiberationSans-Regular.ttf"],
      [iccUrl]: ["CGATS001Compat-v2-micro.icc"],
    };
    for (const [url, names] of Object.entries(files)) {
      expect(url).toMatch(/^https:\/\/books\.example\/pdfjs\/[a-z_]+\/$/);
      const folder = path.join(target, new URL(url).pathname.replace("/pdfjs/", ""));
      for (const name of names) {
        expect(existsSync(path.join(folder, name)), name).toBe(true);
      }
    }
  });

  it("leave out the PDF scripting engine", () => {
    expect(existsSync(path.join(target, "wasm", "quickjs-eval.wasm"))).toBe(false);
  });
});
