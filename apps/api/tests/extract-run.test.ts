import { afterEach, describe, expect, it, vi } from "vitest";
import { strToU8, zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { ExtractBusyError, extractBook } from "../src/services/extract/run.js";
import * as workerCoverLimits from "../src/services/extract/cover-limits.js";
import * as limits from "../src/services/limits.js";

const SLOW = 40_000; // every job starts a thread that compiles TypeScript here
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1]);

function epub(files: Record<string, Uint8Array> = {}): Uint8Array {
  return zipSync({
    "META-INF/container.xml": strToU8('<container><rootfiles><rootfile full-path="c.opf"/></rootfiles></container>'),
    "c.opf": strToU8('<package><metadata><title>T</title></metadata><manifest><item id="a" href="a.xhtml"/><item id="i" href="i.png" properties="cover-image"/></manifest><spine><itemref idref="a"/></spine></package>'),
    "a.xhtml": strToU8("<body>Hello</body>"),
    "i.png": png,
    ...files,
  });
}

afterEach(() => {vi.useRealTimers();});

describe("extractBook (worker thread)", () => {
  it("reads an EPUB and hands back its cover", async () => {
    const book = await extractBook("epub", epub());
    expect(book).toMatchObject({ title: "T", author: null, spineCharCounts: [5], totalChars: 5, cover: { ext: "png", mime: "image/png" } });
    expect(Array.from(book.cover!.bytes)).toEqual(Array.from(png));
  }, SLOW);

  it("reads a PDF", async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    doc.addPage();
    doc.setTitle("Two Pages");
    await expect(extractBook("pdf", await doc.save())).resolves.toEqual({ totalPages: 2, title: "Two Pages", author: null });
  }, SLOW);

  it("reads a book from a slice of a bigger buffer without taking that buffer", async () => {
    const file = epub();
    const shared = new Uint8Array(file.length + 20);
    shared.set(file, 10);
    await expect(extractBook("epub", shared.subarray(10, 10 + file.length))).resolves.toMatchObject({ totalChars: 5 });
    expect(shared.length).toBe(file.length + 20);
  }, SLOW);

  it("keeps the reason of a bad file across the thread", async () => {
    await expect(extractBook("epub", strToU8("PK nope"))).rejects.toMatchObject({ name: "ExtractError", reason: "FILE_UNREADABLE" });
    await expect(extractBook("epub", epub({ "META-INF/rights.xml": strToU8("<rights/>") }))).rejects.toMatchObject({ reason: "FILE_ENCRYPTED" });
  }, SLOW);

  it("survives a file that runs the thread out of memory, then reads the next one", async () => {
    const catalog = `%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages[${"[]".repeat(12_000_000)}]>>\nendobj\n`;
    const hungry = strToU8(`${catalog}xref\n0 2\n0000000000 65535 f \n0000000009 00000 n \ntrailer<</Size 2/Root 1 0 R>>\nstartxref\n${catalog.length}\n%%EOF`);
    await expect(extractBook("pdf", hungry)).rejects.toMatchObject({ name: "ExtractError", reason: "FILE_TOO_COMPLEX" });
    await expect(extractBook("epub", epub())).resolves.toMatchObject({ totalChars: 5 });
  }, SLOW);

  it("keeps the main thread free while it works", async () => {
    let ticks = 0;
    const timer = setInterval(() => {ticks++;}, 5);
    await extractBook("epub", epub({ "a.xhtml": strToU8("lorem ipsum dolor ".repeat(100_000)) })).catch(() => undefined);
    clearInterval(timer);
    expect(ticks).toBeGreaterThan(5);
  }, SLOW);

  it("runs one at a time, queues two and refuses the rest", async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => extractBook("epub", epub())));
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled", "fulfilled", "rejected", "rejected"]);
    expect((results[4] as PromiseRejectedResult).reason).toBeInstanceOf(ExtractBusyError);
    await expect(extractBook("epub", epub())).resolves.toMatchObject({ totalChars: 5 });
  }, SLOW);

  it("stops a job that takes too long, and frees the queue", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const slow = extractBook("epub", epub());
    const outcome = expect(slow).rejects.toMatchObject({ name: "ExtractError", reason: "FILE_TOO_COMPLEX" });
    await vi.advanceTimersByTimeAsync(40_000);
    await outcome;
    vi.useRealTimers();
    await expect(extractBook("epub", epub())).resolves.toMatchObject({ totalChars: 5 });
  }, SLOW);

  it("uses the same cover limits as the upload route", () => {
    expect(workerCoverLimits.MAX_COVER_BYTES).toBe(limits.MAX_COVER_BYTES);
    expect(workerCoverLimits.MAX_COVER_UNPACK_RATIO).toBe(limits.MAX_COVER_UNPACK_RATIO);
  });
});
