import { describe, expect, it } from "vitest";
import {
  csvCell,
  escapeMarkdown,
  exportFileName,
  placeLabel,
  toCsv,
  toMarkdown,
} from "../src/services/export.js";
import type { ExportBook } from "../src/services/export.js";

const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 10, minute));

function book(data: Partial<ExportBook> = {}): ExportBook {
  return {
    title: "Walden",
    author: "Henry David Thoreau",
    highlights: [],
    notes: [],
    bookmarks: [],
    ...data,
  };
}

const highlight = (id: string, position: unknown, text: string, extra: object = {}) => ({
  id,
  position,
  textSnapshot: text,
  color: "yellow",
  createdAt: at(0),
  ...extra,
});
const note = (id: string, body: string, extra: object = {}) => ({
  id,
  body,
  highlightId: null,
  position: null,
  createdAt: at(0),
  ...extra,
});
const bookmark = (id: string, position: unknown, label: string | null, extra: object = {}) => ({
  id,
  position,
  label,
  createdAt: at(0),
  ...extra,
});

describe("Markdown export", () => {
  it("lays out highlights with their notes, then page notes and bookmarks", () => {
    const text = toMarkdown(
      [
        book({
          highlights: [highlight("h1", { page: 12 }, "Simplify, simplify.", { color: "green" })],
          notes: [
            note("n1", "Remember this.", { highlightId: "h1", position: { page: 12 } }),
            note("n2", "A thought\nover two lines", { position: { page: 14 } }),
          ],
          bookmarks: [
            bookmark("b1", { page: 3 }, "Page 3"),
            bookmark("b2", { page: 20 }, "The pond"),
          ],
        }),
      ],
      "book",
    );
    expect(text).toBe(
      [
        "# Walden",
        "by Henry David Thoreau",
        "## Highlights",
        "> Simplify, simplify.",
        "Page 12 · Green",
        "**Note:** Remember this.",
        "## Page notes",
        "- **Page 14:** A thought\n  over two lines",
        "## Bookmarks",
        "- Page 3\n- Page 20: The pond",
      ].join("\n\n") + "\n",
    );
  });

  it("puts highlights in reading order, whatever order they were made in", () => {
    const pdf = toMarkdown(
      [
        book({
          highlights: [
            highlight("c", { page: 9, rects: [{ x: 0.1, y: 0.1, w: 0.2, h: 0.02 }] }, "third"),
            highlight("b", { page: 2, rects: [{ x: 0.1, y: 0.8, w: 0.2, h: 0.02 }] }, "second"),
            highlight("a", { page: 2, rects: [{ x: 0.1, y: 0.2, w: 0.2, h: 0.02 }] }, "first"),
          ],
        }),
      ],
      "book",
    );
    expect(pdf.match(/^> \w+$/gm)).toEqual(["> first", "> second", "> third"]);

    const epub = toMarkdown(
      [
        book({
          highlights: [
            highlight("d", { cfi: "epubcfi(/6/22!/4/2/1:0)", spineIndex: 10 }, "fourth"),
            highlight("c", { cfi: "epubcfi(/6/4[ch,2]!/4/20,/1:0,/1:9)", spineIndex: 1 }, "third"),
            highlight("b", { cfi: "epubcfi(/6/4[ch,2]!/4/4[p10]/1:40)", spineIndex: 1 }, "second"),
            // No spineIndex: the chapter comes from the CFI
            highlight("a", { cfi: "epubcfi(/6/2!/4/8,/1:0,/1:4)" }, "first"),
          ],
        }),
      ],
      "book",
    );
    expect(epub.match(/^> \w+$/gm)).toEqual(["> first", "> second", "> third", "> fourth"]);
    expect(epub).toContain("Chapter 1 · Yellow");
    expect(epub).toContain("Chapter 11 · Yellow");
  });

  it("never exports deleted items, and keeps a note whose highlight was removed", () => {
    const deletedAt = at(5);
    const data = book({
      highlights: [highlight("gone", { page: 1 }, "removed words", { deletedAt })],
      notes: [
        note("n1", "deleted note", { position: { page: 1 }, deletedAt }),
        note("n2", "kept thought", { highlightId: "gone", position: { page: 1 } }),
      ],
      bookmarks: [bookmark("b1", { page: 1 }, "deleted mark", { deletedAt })],
    });
    for (const text of [toMarkdown([data], "book"), toCsv([data])]) {
      expect(text).toContain("kept thought");
      expect(text).not.toContain("removed words");
      expect(text).not.toContain("deleted note");
      expect(text).not.toContain("deleted mark");
    }
    expect(toMarkdown([data], "book")).not.toContain("## Highlights");
  });

  it("keeps book text from turning into Markdown, HTML or Obsidian syntax", () => {
    expect(escapeMarkdown("# not a heading")).toBe(String.raw`\# not a heading`);
    expect(escapeMarkdown("- not a list")).toBe(String.raw`\- not a list`);
    expect(escapeMarkdown("12. not a numbered list")).toBe(String.raw`12\. not a numbered list`);
    expect(escapeMarkdown("> not a quote")).toBe(String.raw`\> not a quote`);
    expect(escapeMarkdown("---")).toBe(String.raw`\---`);
    expect(escapeMarkdown("=")).toBe(String.raw`\=`);
    expect(escapeMarkdown("*stars* `code` [[link]]")).toBe(
      "\\*stars\\* \\`code\\` \\[\\[link\\]\\]",
    );
    expect(escapeMarkdown("<script> & &amp;")).toBe(String.raw`\<script> & \&amp;`);
    expect(escapeMarkdown("a #tag, not C# or #1")).toBe(String.raw`a \#tag, not C# or #1`);
    expect(escapeMarkdown("==mark== ~~out~~ %%hidden%%")).toBe(
      String.raw`\=\=mark\=\= \~\~out\~\~ \%\%hidden\%\%`,
    );
    expect(escapeMarkdown("from $5 to $10")).toBe(String.raw`from \$5 to \$10`);
    expect(escapeMarkdown("    indented\r\nsnake_case _em_")).toBe("indented\nsnake_case \\_em\\_");
    expect(escapeMarkdown("Plain sentence, costing $5.")).toBe("Plain sentence, costing $5.");
  });

  it("quotes every line of a highlight that spans lines", () => {
    const text = toMarkdown(
      [book({ highlights: [highlight("h", { page: 1 }, "one\n\ntwo")] })],
      "book",
    );
    expect(text).toContain("> one\n>\n> two\n\nPage 1 · Yellow");
  });

  it("says so when a book has nothing saved", () => {
    expect(toMarkdown([book({ author: null })], "book")).toBe(
      "# Walden\n\nNo highlights, notes or bookmarks yet.\n",
    );
    expect(toMarkdown([book()], "library")).toBe(
      "# Highlights and notes\n\nNo highlights, notes or bookmarks yet.\n",
    );
  });

  it("puts every book with something saved in one file", () => {
    const text = toMarkdown(
      [
        book({
          title: "Emma",
          author: "Jane Austen",
          bookmarks: [bookmark("a", { page: 2 }, null)],
        }),
        book({ title: "Untouched" }),
        book({ bookmarks: [bookmark("b", { page: 5 }, null)] }),
      ],
      "library",
    );
    expect(text).not.toContain("Untouched");
    expect(text).toContain(
      "## Emma\n\nby Jane Austen\n\n### Bookmarks\n\n- Page 2\n\n---\n\n## Walden",
    );
  });
});

describe("CSV export", () => {
  it("writes a header and one row per item", () => {
    const text = toCsv([
      book({
        highlights: [highlight("h", { page: 2 }, 'He said "go", then left')],
        notes: [
          note("n1", "first", { highlightId: "h", createdAt: at(1) }),
          note("n2", "second", { highlightId: "h", createdAt: at(2) }),
          note("n3", "loose\r\nthought", { position: { page: 4 } }),
        ],
        bookmarks: [bookmark("b", { page: 6 }, "Come back")],
      }),
    ]);
    expect(text).toBe(
      "\uFEFF" +
        [
          '"Book","Author","Type","Place","Color","Highlight","Note"',
          '"Walden","Henry David Thoreau","Highlight","Page 2","Yellow","He said ""go"", then left","first\n\nsecond"',
          '"Walden","Henry David Thoreau","Page note","Page 4","","","loose\nthought"',
          '"Walden","Henry David Thoreau","Bookmark","Page 6","","","Come back"',
        ].join("\r\n") +
        "\r\n",
    );
  });

  it("stops spreadsheets from running a cell as a formula", () => {
    for (const value of ["=SUM(A1)", "+1", "-1", "@cmd", "\t=1", "\r=1", "\n=1"]) {
      expect(csvCell(value).startsWith(`"'`)).toBe(true);
    }
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("a = b")).toBe('"a = b"');
  });

  it("protects titles and authors too", () => {
    const text = toCsv([
      book({ title: "=Title", author: "@author", bookmarks: [bookmark("b", { page: 1 }, "-x")] }),
    ]);
    expect(text).toContain(`"'=Title","'@author","Bookmark","Page 1","","","'-x"`);
  });

  it("is just the header when there is nothing", () => {
    expect(toCsv([])).toBe('\uFEFF"Book","Author","Type","Place","Color","Highlight","Note"\r\n');
  });
});

describe("places and file names", () => {
  it("names the page or chapter, and leaves unknown places empty", () => {
    expect(placeLabel({ page: 7 })).toBe("Page 7");
    expect(placeLabel({ spineIndex: 0, cfi: "x" })).toBe("Chapter 1");
    expect(placeLabel({ cfi: "epubcfi(/6/8!/4/2)" })).toBe("Chapter 4");
    expect(placeLabel(null)).toBe("");
    expect(placeLabel({ cfi: "nonsense" })).toBe("");
  });

  it("makes a safe ASCII file name", () => {
    expect(exportFileName("Walden; or, Life in the Woods", "md")).toBe(
      "Walden-or-Life-in-the-Woods-highlights.md",
    );
    expect(exportFileName("Café: A Room of One’s Own", "csv")).toBe(
      "Cafe-A-Room-of-Ones-Own-highlights.csv",
    );
    expect(exportFileName('../../x"\r\nSet-Cookie: a', "md")).toBe("x-Set-Cookie-a-highlights.md");
    expect(exportFileName("गोदान", "md")).toBe("book-highlights.md");
    expect(exportFileName("a".repeat(300), "md")).toBe(`${"a".repeat(80)}-highlights.md`);
    expect(exportFileName(null, "csv")).toBe("readshelf-highlights.csv");
  });
});
