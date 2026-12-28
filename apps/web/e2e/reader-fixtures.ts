import JSZip from "jszip";
import type { BrowserContext } from "@playwright/test";
import { samplePdf, textPages } from "./pdf-samples";

/** Same port as playwright.config.ts. */
export const APP_URL = `http://localhost:${process.env.E2E_PORT ?? 3000}`;

// Original test text and real file formats. Only the account/storage/API boundary is mocked.
export async function epubFixture() {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  );
  zip.file(
    "OPS/book.opf",
    '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">reader-fixture</dc:identifier><dc:title>A Place to Read</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-12-10T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="one" href="one.xhtml" media-type="application/xhtml+xml"/><item id="two" href="two.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="one"/><itemref idref="two"/></spine></package>',
  );
  zip.file(
    "OPS/nav.xhtml",
    '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol><li><a href="one.xhtml">The quiet room</a></li><li><a href="two.xhtml">The open window</a></li></ol></nav></body></html>',
  );
  const counts: Array<number> = [];
  for (const [index, name] of ["one", "two"].entries()) {
    const title = index === 0 ? "The quiet room" : "The open window";
    const paragraphs = Array.from(
      { length: 24 },
      (_, n) =>
        `Passage ${n + 1}. ${index === 0 ? "A quiet room gives every thought a little space." : "Beyond the open window, the garden offers a different perspective."} We pause beside the book and return to the sentence that matters. Reading makes room for questions; a note keeps the question close to its passage. The morning light falls gently across the page.`,
    );
    counts.push(title.length + paragraphs.join("").length);
    zip.file(
      `OPS/${name}.xhtml`,
      `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${title}</title><style>body{font-family:Georgia,serif;color:#202020}p{margin:0 0 1.2em}h1{font-size:1.6em;font-weight:400}</style></head><body><h1>${title}</h1>${paragraphs.map((p, n) => `<p id="p${n}">${p}</p>`).join("")}</body></html>`,
    );
  }
  return { bytes: await zip.generateAsync({ type: "nodebuffer" }), counts };
}

export function pdfFixture() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 5 0 R 7 0 R] /Count 3 >>",
  ];
  for (let n = 1; n <= 3; n++) {
    const stream =
      n === 1
        ? "0.9 0.9 0.9 rg 50 50 512 692 re f"
        : `BT /F1 20 Tf 60 720 Td (Chapter ${n}: A place to read) Tj 0 -40 Td /F1 13 Tf (The garden offers a different perspective.) Tj 0 -28 Td (Keep a note beside the passage and return to it.) Tj ET`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 9 0 R >> >> /Contents ${n * 2 + 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  }
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  let content = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(content));
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(content);
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets
    .slice(1)
    .map((n) => `${String(n).padStart(10, "0")} 00000 n \n`)
    .join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(content);
}

type Position = { page: number } | { spineIndex: number; charOffset: number; cfi?: string };
export async function mockReader(
  context: BrowserContext,
  format: "epub" | "pdf",
  /** PDF only: a longer book of plain text pages instead of the three-page one. */
  { pdfPages }: { pdfPages?: number } = {},
) {
  const epub = await epubFixture();
  const bytes = format === "epub" ? epub.bytes : pdfPages ? samplePdf(textPages(pdfPages)) : pdfFixture();
  const start: Position = format === "pdf" ? { page: 2 } : { spineIndex: 0, charOffset: 0 };
  const state = {
    preferences: null as unknown,
    settingsPuts: [] as Array<unknown>,
    writes: [] as Array<{
      position: Position;
      intentional: boolean;
      raiseFurthest: boolean;
      preserveFurthest?: boolean;
    }>,
    progress: {
      currentPosition: start,
      furthestPosition: start,
      percentComplete: format === "pdf" ? 66.7 : 0,
      updatedAt: "2026-12-10T00:00:00Z",
      syncVersion: 1,
    },
    notes: [] as Array<Record<string, unknown>>,
    highlights: [] as Array<Record<string, unknown>>,
    bookmarks: [
      {
        id: "bookmark-1",
        position: format === "pdf" ? { page: 3 } : { spineIndex: 1, charOffset: 0 },
        label: "Return to the garden",
      },
    ] as Array<Record<string, unknown>>,
    failNotes: false,
    failProgress: false,
    /** Every API call answers 401. */
    signedOut: false,
    /** The file request never gets a reply. */
    stallFile: false,
    /** Progress row that GET /sync reports to a reader with an older cursor. */
    syncRow: null as (Record<string, unknown> & { syncVersion: number }) | null,
    deletes: [] as Array<string>,
  };
  const rank = (position: Position) =>
    "page" in position ? position.page : position.spineIndex * 100_000 + position.charOffset;
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: "reader-fixture",
      url: `${APP_URL}/`,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await context.route("**/reader-fixture-book", (route) =>
    state.stallFile
      ? undefined
      : route.fulfill({
          body: bytes,
          contentType: format === "pdf" ? "application/pdf" : "application/epub+zip",
        }),
  );
  await context.route(/\/api\//, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const respond = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const fail = () =>
      respond(
        { error: { code: "TEST_RETRY", message: "Connection interrupted. Try again." } },
        503,
      );
    if (state.signedOut) {
      return respond({ error: { code: "UNAUTHENTICATED", message: "Please sign in." } }, 401);
    }
    if (path.endsWith("/file-url")) {
      return respond({
        url: `${APP_URL}/reader-fixture-book`,
        format,
        byteSize: bytes.length,
      });
    }
    if (path === "/api/v1/books/reader-test") {
      return respond({
        book: {
          id: "reader-test",
          title: "A Place to Read — Notes on Rooms, Light, and the Books We Keep",
          author: "Readshelf test fixture",
          format,
          totalPages: format === "pdf" ? (pdfPages ?? 3) : null,
          totalChars: epub.counts.reduce((a, b) => a + b, 0),
          spineCharCounts: epub.counts,
          byteSize: bytes.length,
        },
      });
    }
    if (path.endsWith("/progress")) {
      if (method === "PUT") {
        const body = request.postDataJSON() as (typeof state.writes)[number];
        state.writes.push(body);
        if (state.failProgress) {
          return fail();
        }
        const skippedCurrent =
          !body.intentional && rank(body.position) < rank(state.progress.currentPosition);
        if (!skippedCurrent) {
          state.progress.currentPosition = body.position;
        }
        if (body.intentional && !body.preserveFurthest) {
          state.progress.furthestPosition = body.position;
        } else if (
          body.raiseFurthest &&
          rank(body.position) > rank(state.progress.furthestPosition)
        ) {
          state.progress.furthestPosition = body.position;
        }
        state.progress.percentComplete =
          "page" in state.progress.furthestPosition
            ? (state.progress.furthestPosition.page / (pdfPages ?? 3)) * 100
            : state.progress.furthestPosition.spineIndex * 50;
        return respond({ progress: state.progress, skippedCurrent });
      }
      return respond({ progress: state.progress });
    }
    if (path.endsWith("/settings") || path === "/api/v1/settings/reading") {
      if (method === "PUT") {
        state.preferences = request.postDataJSON().preferences;
        state.settingsPuts.push(state.preferences);
      }
      return respond({ settings: state.preferences ? { preferences: state.preferences } : null });
    }
    for (const kind of ["notes", "highlights", "bookmarks"] as const) {
      if (path.endsWith(`/${kind}`)) {
        if (method === "POST") {
          if (kind === "notes" && state.failNotes) {
            return fail();
          }
          const item = {
            ...request.postDataJSON(),
            id: `${kind}-${state[kind].length + 1}`,
            bookId: "reader-test",
          };
          state[kind].push(item);
          return respond({ [kind.slice(0, -1)]: item });
        }
        return respond({ [kind]: state[kind] });
      }
      if (path.startsWith(`/api/v1/${kind}/`)) {
        const id = path.split("/").at(-1);
        if (method === "DELETE") {
          state.deletes.push(path);
          state[kind] = state[kind].filter((item) => item.id !== id);
          return route.fulfill({ status: 204 });
        }
        const item = state[kind].find((entry) => entry.id === id);
        if (item) {
          Object.assign(item, request.postDataJSON());
        }
        return respond({ [kind.slice(0, -1)]: item });
      }
    }
    if (path === "/api/v1/devices") {
      return respond({ device: { id: "reader-device", label: "Test browser" }, devices: [] });
    }
    if (path === "/api/v1/sync") {
      const since = Number(new URL(request.url()).searchParams.get("since"));
      const cursor = state.syncRow?.syncVersion ?? 1;
      const progress = state.syncRow && since < cursor ? [state.syncRow] : [];
      return respond({ cursor, progress, highlights: [], bookmarks: [], notes: [] });
    }
    if (path.includes("/sessions")) {
      return respond({ session: { id: "reader-session" } });
    }
    return respond({ error: { code: "UNMOCKED", message: path } }, 404);
  });
  return state;
}
