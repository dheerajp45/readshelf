import { ExtractError } from "./errors.js";

/**
 * Server-side PDF inspection at finalize (D034, D035):
 *   - refuse password-protected PDFs
 *   - total pages come from the file, never from the user
 *   - read title/author when the PDF has them
 */
export type PdfInfo = {
  totalPages: number;
  title: string | null;
  author: string | null;
};

const MAX_PAGES = 20_000;

export async function extractPdf(bytes: Uint8Array): Promise<PdfInfo> {
  // Loaded lazily: pdf.js is big, and only finalize needs it.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  // pdf.js takes ownership of the buffer, so give it a copy.
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    disableFontFace: true,
    useSystemFonts: false,
    stopAtErrors: false,
    verbosity: 0,
  });

  try {
    const doc = await loadingTask.promise;
    const totalPages = doc.numPages;
    if (!Number.isInteger(totalPages) || totalPages < 1) {
      throw new ExtractError("FILE_UNREADABLE", "This PDF has no pages.");
    }
    if (totalPages > MAX_PAGES) {
      throw new ExtractError("FILE_TOO_COMPLEX", "This PDF has too many pages.");
    }

    let title: string | null = null;
    let author: string | null = null;
    try {
      const meta = await doc.getMetadata();
      const info = (meta.info ?? {}) as { Title?: unknown; Author?: unknown };
      title = cleanMeta(info.Title);
      author = cleanMeta(info.Author);
    } catch {
      // Metadata is optional — a PDF without it is still fine.
    }

    return { totalPages, title, author };
  } catch (error) {
    if (error instanceof ExtractError) {throw error;}
    const name = (error as { name?: string } | null)?.name;
    if (name === "PasswordException") {
      throw new ExtractError("FILE_ENCRYPTED", "This PDF is password-protected, so it can't be read here.");
    }
    throw new ExtractError("FILE_UNREADABLE", "This PDF file is damaged and can't be opened.");
  } finally {
    // Frees the document and its worker
    await loadingTask.destroy().catch(() => undefined);
  }
}

function cleanMeta(value: unknown): string | null {
  if (typeof value !== "string") {return null;}
  const text = value.replaceAll(/\s+/g, " ").trim();
  // Many tools write junk like "untitled" or "Microsoft Word - doc1.docx"
  if (!text || /^untitled$/i.test(text)) {return null;}
  return text.slice(0, 300);
}
