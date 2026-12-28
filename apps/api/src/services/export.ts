/**
 * Turns a reader's highlights, notes and bookmarks into a Markdown or CSV file (D124).
 * Pure functions: the route loads the rows, this orders and formats them.
 */

type Row = { id: string; position: unknown; createdAt: Date; deletedAt?: Date | null };

export type ExportHighlight = Row & { textSnapshot: string; color: string };
export type ExportNote = Row & { body: string; highlightId: string | null };
export type ExportBookmark = Row & { label: string | null };

export type ExportBook = {
  title: string;
  author: string | null;
  highlights: Array<ExportHighlight>;
  notes: Array<ExportNote>;
  bookmarks: Array<ExportBookmark>;
};

export type ExportFormat = "md" | "csv";
/** "book" = one book; "library" = every book in one file (books with nothing saved are left out). */
export type ExportScope = "book" | "library";

export const EXPORT_CONTENT_TYPE: Record<ExportFormat, string> = {
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
};

const NOTHING_SAVED = "No highlights, notes or bookmarks yet.";

// ---------- Places and reading order ----------

type Position = { page?: unknown; spineIndex?: unknown; cfi?: unknown; rects?: unknown };

function asPosition(value: unknown): Position {
  return value && typeof value === "object" ? value : {};
}

/** The numbers of an EPUB CFI in document order (a range counts from where it starts). */
function cfiSteps(cfi: unknown): Array<number> {
  if (typeof cfi !== "string") {
    return [];
  }
  const inner = /^epubcfi\((.*)\)$/.exec(cfi.trim())?.[1];
  if (!inner) {
    return [];
  }
  // [ids and text hints] may hold digits and commas of their own
  const parts = inner.replaceAll(/\[(?:\^.|[^\]^])*\]/g, "").split(",");
  const path = parts.length === 3 ? parts[0]! + parts[1]! : parts[0]!;
  return (path.match(/\d+/g) ?? []).map(Number);
}

/** Zero-based chapter of an EPUB position: stored, or read from the CFI (/6/4 is the second one). */
function spineIndexOf(position: Position): number | null {
  if (typeof position.spineIndex === "number") {
    return position.spineIndex;
  }
  const [spine, item] = cfiSteps(position.cfi);
  return spine === 6 && item !== undefined && item >= 2 ? item / 2 - 1 : null;
}

/** "Page 12" or "Chapter 3"; empty when the row has no place. */
export function placeLabel(position: unknown): string {
  const value = asPosition(position);
  if (typeof value.page === "number") {
    return `Page ${value.page}`;
  }
  const spineIndex = spineIndexOf(value);
  return spineIndex === null ? "" : `Chapter ${spineIndex + 1}`;
}

function orderKey(position: unknown): Array<number> {
  const value = asPosition(position);
  if (typeof value.page === "number") {
    const rects = Array.isArray(value.rects)
      ? (value.rects as Array<{ x: number; y: number }>)
      : [];
    const first = [...rects].sort((a, b) => a.y - b.y || a.x - b.x)[0];
    return first ? [value.page, first.y, first.x] : [value.page];
  }
  const spineIndex = spineIndexOf(value);
  return spineIndex === null
    ? [Number.MAX_SAFE_INTEGER]
    : [spineIndex, ...cfiSteps(value.cfi).slice(2)];
}

function compareKeys(a: Array<number>, b: Array<number>): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      return a[i]! - b[i]!;
    }
  }
  return a.length - b.length;
}

function inReadingOrder<T extends Row>(rows: Array<T>): Array<T> {
  return rows
    .flatMap((row) => (row.deletedAt ? [] : [{ row, key: orderKey(row.position) }]))
    .sort(
      (a, b) => compareKeys(a.key, b.key) || a.row.createdAt.getTime() - b.row.createdAt.getTime(),
    )
    .map(({ row }) => row);
}

/** Drops deleted rows, sorts by place, and puts each note under its highlight or among page notes. */
function arrange(book: ExportBook) {
  const highlights = inReadingOrder(book.highlights);
  const attached = new Map<string, Array<ExportNote>>(highlights.map((h) => [h.id, []]));
  const pageNotes: Array<ExportNote> = [];
  for (const note of inReadingOrder(book.notes)) {
    const list = note.highlightId ? attached.get(note.highlightId) : undefined;
    if (list) {
      list.push(note);
    } else {
      // Includes notes whose highlight was removed: the note itself was kept
      pageNotes.push(note);
    }
  }
  return {
    highlights: highlights.map((highlight) => ({
      ...highlight,
      notes: attached
        .get(highlight.id)!
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
    })),
    pageNotes,
    bookmarks: inReadingOrder(book.bookmarks),
  };
}

type Arranged = ReturnType<typeof arrange>;

function isEmpty({ highlights, pageNotes, bookmarks }: Arranged): boolean {
  return highlights.length + pageNotes.length + bookmarks.length === 0;
}

/** The reader saves the place as the label when nothing else is typed; don't print it twice. */
function ownLabel(bookmark: ExportBookmark): string {
  const label = bookmark.label?.trim() ?? "";
  return label === placeLabel(bookmark.position) ? "" : label;
}

function colorName(color: string): string {
  return color.charAt(0).toUpperCase() + color.slice(1);
}

function normalizeNewlines(text: string): string {
  return text.replaceAll(/\r\n?|[\u2028\u2029]/g, "\n");
}

// ---------- Markdown ----------

/** Escape only what would change how a line reads in Markdown, Obsidian or Notion. */
function escapeMarkdownLine(line: string): string {
  let out = line
    // Four leading spaces would turn the line into a code block
    .trim()
    .replaceAll(/[\\`*[\]]/g, String.raw`\$&`)
    // Underscores inside a word (snake_case) are already plain text
    .replaceAll(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, String.raw`\_`)
    // HTML and entities
    .replaceAll(/<(?=[A-Za-z!/?])/g, String.raw`\<`)
    .replaceAll(/&(?=#?\w+;)/g, String.raw`\&`)
    // Obsidian tags, strikethrough, highlight and comment marks
    .replaceAll(/(^|[\s(])#(?=[\p{L}_])/gu, String.raw`$1\#`)
    .replaceAll(/~~|==|%%/g, (mark) => `\\${mark[0]}\\${mark[1]}`);
  // Two dollar signs on a line would be read as maths
  if ((out.match(/\$/g)?.length ?? 0) > 1) {
    out = out.replaceAll("$", String.raw`\$`);
  }
  // Line starts that would make a quote, table, heading, list or divider
  return out
    .replace(/^(?=[>|]|#{1,6}(?:\s|$)|[-+](?:\s|$)|-(?:\s*-)+$|=+$)/, "\\")
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, String.raw`$1\$2`);
}

export function escapeMarkdown(text: string): string {
  return normalizeNewlines(text).split("\n").map(escapeMarkdownLine).join("\n");
}

function oneLine(text: string): string {
  return escapeMarkdownLine(text.replaceAll(/\s+/g, " "));
}

/** A list item whose later lines stay inside it. */
function listItem(place: string, text: string): string {
  const lead = place ? `**${place}:** ` : "";
  return `- ${lead}${escapeMarkdown(text).replaceAll("\n", "\n  ")}`;
}

/** Blocks of one book, each separated from the next by a blank line. */
function markdownBook(book: ExportBook, arranged: Arranged, level: number): Array<string> {
  const heading = "#".repeat(level);
  const blocks = [`${heading} ${oneLine(book.title)}`];
  if (book.author?.trim()) {
    blocks.push(`by ${oneLine(book.author)}`);
  }
  if (isEmpty(arranged)) {
    blocks.push(NOTHING_SAVED);
    return blocks;
  }
  const { highlights, pageNotes, bookmarks } = arranged;
  if (highlights.length > 0) {
    blocks.push(`${heading}# Highlights`);
    for (const highlight of highlights) {
      blocks.push(
        escapeMarkdown(highlight.textSnapshot).replaceAll(/^/gm, "> ").replaceAll(/ +$/gm, ""),
        [placeLabel(highlight.position), colorName(highlight.color)].filter(Boolean).join(" · "),
      );
      for (const note of highlight.notes) {
        blocks.push(`**Note:** ${escapeMarkdown(note.body)}`);
      }
    }
  }
  if (pageNotes.length > 0) {
    blocks.push(
      `${heading}# Page notes`,
      pageNotes.map((note) => listItem(placeLabel(note.position), note.body)).join("\n"),
    );
  }
  if (bookmarks.length > 0) {
    blocks.push(
      `${heading}# Bookmarks`,
      bookmarks
        .map((bookmark) => {
          const place = placeLabel(bookmark.position);
          const label = oneLine(ownLabel(bookmark));
          return `- ${[place, label].filter(Boolean).join(": ") || "Saved place"}`;
        })
        .join("\n"),
    );
  }
  return blocks;
}

export function toMarkdown(books: Array<ExportBook>, scope: ExportScope): string {
  let blocks: Array<string>;
  if (scope === "book") {
    blocks = books.flatMap((book) => markdownBook(book, arrange(book), 1));
  } else {
    const sections = books.flatMap((book) => {
      const arranged = arrange(book);
      return isEmpty(arranged) ? [] : [markdownBook(book, arranged, 2)];
    });
    blocks = [
      "# Highlights and notes",
      ...(sections.length === 0
        ? [NOTHING_SAVED]
        : sections.flatMap((section, index) => (index === 0 ? section : ["---", ...section]))),
    ];
  }
  return `${blocks.join("\n\n")}\n`;
}

// ---------- CSV ----------

const CSV_HEADER = ["Book", "Author", "Type", "Place", "Color", "Highlight", "Note"];

/** RFC 4180 quoting, plus a leading quote so spreadsheets never run a cell as a formula. */
export function csvCell(value: string): string {
  let text = normalizeNewlines(value);
  if (/^[=+\-@\t\n]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

function csvRows(book: ExportBook): Array<Array<string>> {
  const { highlights, pageNotes, bookmarks } = arrange(book);
  const row = (type: string, position: unknown, color: string, highlight: string, note: string) => [
    book.title,
    book.author ?? "",
    type,
    placeLabel(position),
    color,
    highlight,
    note,
  ];
  return [
    ...highlights.map((h) =>
      row(
        "Highlight",
        h.position,
        colorName(h.color),
        h.textSnapshot,
        h.notes.map((note) => note.body).join("\n\n"),
      ),
    ),
    ...pageNotes.map((note) => row("Page note", note.position, "", "", note.body)),
    ...bookmarks.map((b) => row("Bookmark", b.position, "", "", ownLabel(b))),
  ];
}

export function toCsv(books: Array<ExportBook>): string {
  const rows = [CSV_HEADER, ...books.flatMap(csvRows)];
  // The byte order mark makes Excel read accents and curly quotes correctly
  return `\uFEFF${rows.map((cells) => cells.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export function formatExport(
  format: ExportFormat,
  books: Array<ExportBook>,
  scope: ExportScope,
): string {
  return format === "csv" ? toCsv(books) : toMarkdown(books, scope);
}

// ---------- File name ----------

/** Plain ASCII, so it is safe in a header and on every computer. */
export function exportFileName(title: string | null, format: ExportFormat): string {
  if (title === null) {
    return `readshelf-highlights.${format}`;
  }
  const name = title
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/['’]/g, "")
    .replaceAll(/[^A-Za-z0-9]+/g, "-")
    .slice(0, 80)
    .replaceAll(/^-+|-+$/g, "");
  return `${name || "book"}-highlights.${format}`;
}
