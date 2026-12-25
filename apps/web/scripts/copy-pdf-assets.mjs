// Copies the pdf.js files that are fetched at run time (image decoders, CJK character maps,
// standard fonts, colour profile) into public/pdfjs. Runs before `dev` and `build`.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const FOLDERS = ["wasm", "cmaps", "standard_fonts", "iccs"];

const webRoot = path.resolve(import.meta.dirname, "..");
const target = path.resolve(process.argv[2] ?? path.join(webRoot, "public", "pdfjs"));
// The main entry is build/pdf.mjs in every pdfjs-dist layout.
const source = path.resolve(
  path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist")),
  "..",
);
const { version } = JSON.parse(readFileSync(path.join(source, "package.json"), "utf8"));
const stamp = path.join(target, "version.txt");

const current =
  existsSync(stamp) &&
  readFileSync(stamp, "utf8").trim() === version &&
  FOLDERS.every((folder) => existsSync(path.join(target, folder)));

if (!current) {
  mkdirSync(target, { recursive: true });
  for (const folder of FOLDERS) {
    rmSync(path.join(target, folder), { recursive: true, force: true });
    cpSync(path.join(source, folder), path.join(target, folder), {
      recursive: true,
      // Only for scripts inside PDFs, which the reader never runs.
      filter: (file) => !path.basename(file).startsWith("quickjs"),
    });
  }
  writeFileSync(stamp, `${version}\n`);
}
