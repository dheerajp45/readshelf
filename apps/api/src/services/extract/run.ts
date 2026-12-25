import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import type { WorkerOptions } from "node:worker_threads";
import type { BookFormat } from "../limits.js";
import { ExtractError } from "./errors.js";
import type { ExtractFailureReason } from "./errors.js";

/**
 * Reads uploaded books in a worker thread, so a hostile or huge file can't block or crash the API.
 * The host has 512 MB and 0.1 CPU: one file at a time, a short queue, and a new thread per file so
 * all its memory comes back (and a crash leaves nothing to repair).
 */
export type ExtractedBook = {
  title: string | null;
  author: string | null;
  totalPages?: number;
  spineCharCounts?: Array<number>;
  totalChars?: number;
  cover?: { bytes: Uint8Array; ext: string; mime: string } | null;
};

/** Too many files are waiting. Nothing is wrong with this one: try again shortly. */
export class ExtractBusyError extends Error {
  constructor() {
    super("The server is busy adding other books. Please try again in a minute.");
    this.name = "ExtractBusyError";
  }
}

export type ExtractJob = { format: BookFormat; bytes: Uint8Array };
export type ExtractMessage =
  | { type: "pages"; totalPages: number }
  | { type: "done"; book: ExtractedBook }
  | { type: "refused"; reason: ExtractFailureReason; message: string };

const JOB_TIMEOUT_MS = 40_000; // wall time; normal books need well under 1 s of CPU
const MAX_WAIT_MS = 40_000; // keeps the whole request inside proxy timeouts
const MAX_WAITING = 2;
const MAX_WAITING_BYTES = 50 * 1024 * 1024; // waiting files sit in memory
const RESOURCE_LIMITS = { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 4, stackSizeMb: 4 };

let isRunning = false;
let waitingBytes = 0;
const waiting: Array<() => void> = [];

/** May take ownership of `bytes`: don't use them afterwards. Bad files throw ExtractError. */
export async function extractBook(format: BookFormat, bytes: Uint8Array): Promise<ExtractedBook> {
  await takeTurn(bytes.byteLength);
  try {
    return await runWorker({ format, bytes });
  } finally {
    const next = waiting.shift();
    if (next) {next();} // the turn passes straight on
    else {isRunning = false;}
  }
}

async function takeTurn(size: number): Promise<void> {
  if (!isRunning) {
    isRunning = true;
    return;
  }
  if (waiting.length >= MAX_WAITING || waitingBytes + size > MAX_WAITING_BYTES) {throw new ExtractBusyError();}
  waitingBytes += size;
  try {
    await new Promise<void>((resolve, reject) => {
      const start = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(() => {
        waiting.splice(waiting.indexOf(start), 1);
        reject(new ExtractBusyError());
      }, MAX_WAIT_MS);
      waiting.push(start);
    });
  } finally {
    waitingBytes -= size;
  }
}

async function runWorker(job: ExtractJob): Promise<ExtractedBook> {
  const worker = startWorker(job);
  let timer: NodeJS.Timeout | undefined;
  let totalPages: number | undefined;
  try {
    return await new Promise<ExtractedBook>((resolve, reject) => {
      // Once a PDF's pages are known the book is usable: title and author are only extras.
      const giveUp = (error: Error) => {
        if (totalPages === undefined) {reject(error);}
        else {resolve({ title: null, author: null, totalPages });}
      };
      timer = setTimeout(
        () => giveUp(new ExtractError("FILE_TOO_COMPLEX", "This file takes too long to read, so it can't be added.")),
        JOB_TIMEOUT_MS,
      );
      worker.on("message", (message: ExtractMessage) => {
        if (message.type === "pages") {({ totalPages } = message);}
        else if (message.type === "done") {resolve(message.book);}
        else {reject(new ExtractError(message.reason, message.message));}
      });
      worker.on("error", (error: Error & { code?: string }) => {
        const isOutOfMemory = error.code === "ERR_WORKER_OUT_OF_MEMORY";
        giveUp(isOutOfMemory ? new ExtractError("FILE_TOO_COMPLEX", "This file is too complex to read, so it can't be added.") : error);
      });
      worker.on("exit", (code) => giveUp(new Error(`Book worker stopped early (exit code ${code})`)));
    });
  } finally {
    clearTimeout(timer);
    await worker.terminate(); // before the next job starts, so memory never doubles
  }
}

/** tsx keeps its cache in the temp folder and can't find it without these. */
function tempFolderEnv(): NodeJS.Dict<string> {
  const names = ["TEMP", "TMP", "TMPDIR"].filter((name) => process.env[name] !== undefined);
  return Object.fromEntries(names.map((name) => [name, process.env[name]]));
}

function startWorker(job: ExtractJob): Worker {
  // Built code runs as plain JavaScript. In dev and tests this file is TypeScript, and so is the worker.
  const isTypeScript = new URL(import.meta.url).pathname.endsWith(".ts");
  const url = new URL(isTypeScript ? "./worker.ts" : "./worker.js", import.meta.url);
  const options: WorkerOptions = {
    name: "extract-book",
    resourceLimits: RESOURCE_LIMITS,
    env: isTypeScript ? tempFolderEnv() : {}, // never hand our secrets to code that reads hostile files
    execArgv: isTypeScript ? ["--import", pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href] : [],
  };
  const { bytes } = job;
  const ownsBuffer = bytes.buffer instanceof ArrayBuffer && bytes.byteLength === bytes.buffer.byteLength;
  if (ownsBuffer) {
    try {
      return new Worker(url, { ...options, workerData: job, transferList: [bytes.buffer] });
    } catch (error) {
      if ((error as { name?: string }).name !== "DataCloneError") {throw error;} // not transferable: copy it below
    }
  }
  const copy = new Uint8Array(bytes);
  return new Worker(url, { ...options, workerData: { ...job, bytes: copy }, transferList: [copy.buffer] });
}
