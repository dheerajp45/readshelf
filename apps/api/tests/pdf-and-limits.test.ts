import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { detectFormat } from "../src/services/extract/magic.js";
import { extractPdf } from "../src/services/extract/pdf.js";
import {
  computeUsedBytes,
  formatFromFileName,
  titleFromFileName,
} from "../src/services/limits.js";

async function buildPdf(pages: number, title?: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {doc.addPage([300, 400]);}
  if (title) {
    doc.setTitle(title);
    doc.setAuthor("Sam Author");
  }
  return doc.save();
}

describe("extractPdf", () => {
  it("counts pages and reads metadata from the file (D034)", async () => {
    const bytes = await buildPdf(3, "Field Notes");
    expect(detectFormat(bytes)).toBe("pdf");
    const info = await extractPdf(bytes);
    expect(info).toEqual({ totalPages: 3, title: "Field Notes", author: "Sam Author" });
  });

  it("works without metadata", async () => {
    const info = await extractPdf(await buildPdf(1));
    expect(info.totalPages).toBe(1);
    expect(info.title).toBeNull();
  });

  it("rejects garbage that only claims to be a PDF", async () => {
    const fake = new TextEncoder().encode("%PDF-1.7\nthis is not really a pdf");
    await expect(extractPdf(fake)).rejects.toMatchObject({ reason: "FILE_UNREADABLE" });
  });
});

describe("limits (D031, D088)", () => {
  it("detects format from file name", () => {
    expect(formatFromFileName("Book.PDF")).toBe("pdf");
    expect(formatFromFileName("novel.epub")).toBe("epub");
    expect(formatFromFileName("comic.cbz")).toBeNull();
  });

  it("builds a title from the file name", () => {
    expect(titleFromFileName("my_great_book.pdf")).toBe("my great book");
    expect(titleFromFileName(".pdf")).toBe("Untitled");
  });

  it("counts finalized books plus only unexpired pending uploads", () => {
    const now = new Date("2026-11-25T10:00:00Z");
    const used = computeUsedBytes(
      [{ byteSize: 100 }, { byteSize: 50 }],
      [
        { declaredSize: 30, expiresAt: new Date("2026-11-25T10:05:00Z") },
        { declaredSize: 999, expiresAt: new Date("2026-11-25T09:59:00Z") },
      ],
      now,
    );
    expect(used).toBe(180);
  });

  it("rejects unknown bytes", () => {
    expect(detectFormat(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});
