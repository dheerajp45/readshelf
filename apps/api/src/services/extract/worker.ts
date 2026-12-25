import { parentPort, workerData } from "node:worker_threads";
import { extractEpub } from "./epub.js";
import { ExtractError } from "./errors.js";
import { extractPdf } from "./pdf.js";
import type { ExtractJob, ExtractMessage } from "./run.js";

/** One job per thread: read the file, answer, exit. Everything it used is freed with the thread. */
const { format, bytes } = workerData as ExtractJob;
const send = (message: ExtractMessage, transfer: Array<ArrayBuffer> = []) => parentPort?.postMessage(message, transfer);

try {
  if (format === "pdf") {
    const book = await extractPdf(bytes, (totalPages) => send({ type: "pages", totalPages }));
    send({ type: "done", book });
  } else {
    const book = extractEpub(bytes);
    send({ type: "done", book }, book.cover ? [book.cover.bytes.buffer as ArrayBuffer] : []);
  }
} catch (error) {
  if (!(error instanceof ExtractError)) {throw error;} // reaches run.ts as the worker's "error" event
  send({ type: "refused", reason: error.reason, message: error.message });
}
