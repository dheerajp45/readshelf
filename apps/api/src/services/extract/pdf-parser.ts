import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

/**
 * Talks straight to the parser half of pdf.js. The usual `getDocument` also loads the display half
 * (about 20 MB and a third of the start-up time) only to pass messages; we never draw a page.
 * The message names belong to pdf.js, so tests/pdf-and-limits.test.ts must pass after an upgrade.
 */
type PdfMessage = {
  sourceName: string;
  targetName: string;
  action?: string;
  callback?: number; // 1 = data, 2 = error
  callbackId?: number;
  data?: unknown;
  reason?: unknown;
};
type Listener = (event: { data: PdfMessage }) => void;
type ParserPort = { postMessage: (message: PdfMessage) => void; addEventListener: (type: string, listener: Listener) => void };
type ParserModule = { WorkerMessageHandler: { initializeFromPort: (port: ParserPort) => void } };

export type PdfParser = {
  numPages: number;
  /** The PDF's own Info fields. Also makes pdf.js read the XMP metadata, which can be costly. */
  readInfo: () => Promise<Record<string, unknown>>;
};

const require = createRequire(import.meta.url);
const DOC_ID = "book";

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void };

function defer<T>(): Deferred<T> {
  let resolve!: Deferred<T>["resolve"];
  let reject!: Deferred<T>["reject"];
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

/** Rejects with pdf.js's own exceptions (PasswordException, InvalidPDFException, …). Uses `data` without copying. */
export async function openPdf(data: Uint8Array): Promise<PdfParser> {
  const parserUrl = pathToFileURL(require.resolve("pdfjs-dist/legacy/build/pdf.worker.min.mjs")).href;
  const { WorkerMessageHandler } = (await import(/* @vite-ignore */ parserUrl)) as ParserModule;
  const { version } = require("pdfjs-dist/package.json") as { version: string };

  const listeners: Array<Listener> = [];
  const replies = new Map<number, Deferred<unknown>>();
  const opened = defer<number>();
  let lastId = 0;

  const send = (targetName: string, action: string, payload?: unknown, callbackId?: number) => {
    const sourceName = targetName === "worker" ? "main" : DOC_ID;
    for (const listener of listeners) {
      listener({ data: { sourceName, targetName, action, data: payload, ...(callbackId && { callbackId }) } });
    }
  };
  const ask = (targetName: string, action: string, payload?: unknown) => {
    const reply = defer<unknown>();
    replies.set(++lastId, reply);
    send(targetName, action, payload, lastId);
    return reply.promise;
  };

  WorkerMessageHandler.initializeFromPort({
    addEventListener: (_type, listener) => {listeners.push(listener);},
    postMessage: (message) => {
      if (message.callback) {
        const reply = replies.get(message.callbackId ?? 0);
        if (message.callback === 1) {reply?.resolve(message.data);}
        else {reply?.reject(message.reason);}
      } else if (message.action === "GetDoc") {
        opened.resolve((message.data as { pdfInfo: { numPages: number } }).pdfInfo.numPages);
      } else if (message.action === "DocException" || message.action === "PasswordRequest") {
        opened.reject(message.data);
      }
    },
  });

  send("worker", "configure", { verbosity: 0 });
  const parserName = (await ask("worker", "GetDocRequest", {
    docId: DOC_ID,
    apiVersion: version,
    data,
    password: null,
    disableAutoFetch: true,
    rangeChunkSize: 65_536,
    docBaseUrl: null,
    enableXfa: false,
    evaluatorOptions: { ignoreErrors: true, disableFontFace: true, useSystemFonts: false, useWasm: false, maxImageSize: -1 },
  })) as string;
  send(parserName, "Ready");

  return {
    numPages: await opened.promise,
    readInfo: async () => {
      const [info] = (await ask(parserName, "GetMetadata")) as [Record<string, unknown> | null];
      return info ?? {};
    },
  };
}
