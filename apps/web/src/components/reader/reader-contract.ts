/** Shared contract between the reader shell and the format-specific readers. */

/**
 * Selection bounds in viewport coordinates (CSS px). The shell positions the
 * contextual toolbar above this box.
 */
export type ReaderSelectionAnchor = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export type PdfBookSelection = {
  text: string;
  page: number;
  rects: Array<{ x: number; y: number; w: number; h: number }>;
  anchor: ReaderSelectionAnchor;
};

export type EpubBookSelection = {
  text: string;
  cfiRange: string;
  spineIndex: number;
  anchor: ReaderSelectionAnchor;
};

export type ReaderSelection =
  ({ format: "pdf" } & PdfBookSelection) | ({ format: "epub" } & EpubBookSelection);

/** One navigation row from an EPUB nav document or a PDF outline. */
export type ReaderOutlineItem = {
  id: string;
  label: string;
  depth: number;
  /** EPUB target (spine href, may include #fragment). */
  href?: string;
  /** PDF target page (1-based). */
  page?: number;
};

export type ReaderSearchHit = {
  id: string;
  /** Short place label, e.g. a chapter name or "Page 14". */
  label: string;
  /** Passage around the match, with ellipses. */
  excerpt: string;
  /** EPUB CFI target. */
  cfi?: string;
  /** PDF page target. */
  page?: number;
};

export type ReaderSearchResult = {
  hits: Array<ReaderSearchHit>;
  /** Honest scope note when the search could not cover the whole book. */
  note?: string;
};

/** Both readers expose the same small command surface to the shell. */
export type ReaderApi = {
  search: (query: string, signal: AbortSignal) => Promise<ReaderSearchResult>;
  jumpToHit: (hit: ReaderSearchHit) => void;
  goToOutline?: (item: ReaderOutlineItem) => void;
  goToPage?: (page: number) => void;
  next?: () => void;
  prev?: () => void;
  /** Clear the book selection after a highlight or note is saved. */
  clearSelection?: () => void;
};

/** PDF layouts and zoom modes (fixed pages — never reflowed). */
export type PdfReadMode = "pages" | "scroll";
export type PdfFit = "custom" | "width" | "page";

/** Manual zoom limits. Kept here so the shell can use them without loading the PDF engine. */
export const PDF_ZOOM_MIN = 0.5;
export const PDF_ZOOM_MAX = 3;
