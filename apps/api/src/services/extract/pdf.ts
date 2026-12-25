import { ExtractError } from "./errors.js";
import { openPdf } from "./pdf-parser.js";

/**
 * Server-side PDF inspection at finalize (D034, D035):
 *   - refuse password-protected PDFs
 *   - total pages come from the file, never from the user
 *   - read title/author when the PDF has them
 *
 * Runs in the worker (run.ts). Takes ownership of `bytes`.
 */
export type PdfInfo = {
  totalPages: number;
  title: string | null;
  author: string | null;
};

const MAX_PAGES = 20_000;
const MB = 1024 * 1024;
const MAX_BUFFER_BYTES = 16 * MB; // one unpacked stream while opening (page index of ~1M objects)
const MAX_INFO_BUFFER_BYTES = 2 * MB; // the same while reading title/author
const MAX_TOTAL_BUFFER_BYTES = 256 * MB;

/** `onPages` fires once the page count is known; title and author are optional extras after that. */
export async function extractPdf(bytes: Uint8Array, onPages?: (totalPages: number) => void): Promise<PdfInfo> {
  const guard = guardBuffers(MAX_BUFFER_BYTES);
  try {
    const pdf = await openPdf(bytes);
    const totalPages = pdf.numPages;
    if (!Number.isInteger(totalPages) || totalPages < 1) {
      throw new ExtractError("FILE_UNREADABLE", "This PDF has no pages.");
    }
    if (totalPages > MAX_PAGES) {
      throw new ExtractError("FILE_TOO_COMPLEX", "This PDF has too many pages.");
    }
    onPages?.(totalPages);

    let title: string | null = null;
    let author: string | null = null;
    guard.setLimit(MAX_INFO_BUFFER_BYTES);
    try {
      const info = await pdf.readInfo();
      title = cleanMeta(info.Title);
      author = cleanMeta(info.Author);
    } catch {
      // Metadata is optional — a PDF without it is still fine.
    }

    return { totalPages, title, author };
  } catch (error) {
    if (error instanceof ExtractError) {throw error;}
    if (guard.tripped()) {
      throw new ExtractError("FILE_TOO_COMPLEX", "This PDF is too large once unpacked.");
    }
    const name = (error as { name?: string } | null)?.name;
    if (name === "PasswordException") {
      throw new ExtractError("FILE_ENCRYPTED", "This PDF is password-protected, so it can't be read here.");
    }
    throw new ExtractError("FILE_UNREADABLE", "This PDF file is damaged and can't be opened.");
  } finally {
    guard.remove();
  }
}

/**
 * pdf.js grows its unpacking buffers without a limit, and the worker's heap limit doesn't cover them.
 * So cap every `new Uint8Array(size)` in this thread while the PDF is open.
 */
function guardBuffers(initialLimit: number) {
  const original = globalThis.Uint8Array;
  let limit = initialLimit;
  let total = 0;
  let tripped = false;
  const guarded: typeof Uint8Array = new Proxy(original, {
    construct(target, args: Array<unknown>, newTarget) {
      const size = args[0];
      if (typeof size === "number" && size > 0) {
        total += size;
        if (size > limit || total > MAX_TOTAL_BUFFER_BYTES) {
          tripped = true;
          throw new RangeError("PDF buffer limit reached");
        }
      }
      return Reflect.construct(target, args, newTarget === guarded ? target : newTarget) as Uint8Array;
    },
  });
  globalThis.Uint8Array = guarded;
  return {
    setLimit: (bytes: number) => {limit = bytes;},
    tripped: () => tripped,
    remove: () => {globalThis.Uint8Array = original;},
  };
}

function cleanMeta(value: unknown): string | null {
  if (typeof value !== "string") {return null;}
  const text = value.slice(0, 10_000).replaceAll(/\s+/g, " ").trim();
  // Many tools write junk like "untitled" or "Microsoft Word - doc1.docx"
  if (!text || /^untitled$/i.test(text)) {return null;}
  return text.slice(0, 300);
}
