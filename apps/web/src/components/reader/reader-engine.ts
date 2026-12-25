/** Each format's engine is its own download, fetched only for that kind of book. */
async function loadPdfEngine() {
  const [{ PdfReader }, { PdfThumbnailGrid, releasePdfThumbnails }] = await Promise.all([
    import("./pdf-reader"),
    import("./pdf-thumbnail-grid"),
  ]);
  return { format: "pdf" as const, PdfReader, PdfThumbnailGrid, releasePdfThumbnails };
}

async function loadEpubEngine() {
  const { EpubReader } = await import("./epub-reader");
  return { format: "epub" as const, EpubReader };
}

export type PdfEngine = Awaited<ReturnType<typeof loadPdfEngine>>;
export type ReaderEngine = PdfEngine | Awaited<ReturnType<typeof loadEpubEngine>>;

export async function loadReaderEngine(format: "pdf" | "epub"): Promise<ReaderEngine> {
  try {
    return await (format === "pdf" ? loadPdfEngine() : loadEpubEngine());
  } catch (error) {
    throw new Error("The reader didn't load. Check your connection and try again.", {
      cause: error,
    });
  }
}
