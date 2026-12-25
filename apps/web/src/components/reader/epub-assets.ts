type ZipEntry = {
  async: ((type: "string" | "base64") => Promise<string>) &
    ((type: "uint8array") => Promise<Uint8Array<ArrayBuffer>>);
};
export type BookZip = { file: (name: string) => ZipEntry | null };

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  css: "text/css",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  wav: "audio/wav",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  vtt: "text/vtt",
};

/** Types a browser never treats as a page, so a blob on our origin can't run anything. */
const BLOB_SAFE =
  /^(?:image\/(?:png|jpeg|gif|webp|avif|bmp)|font\/(?:woff2?|ttf|otf)|audio\/(?:mpeg|mp4|ogg|wav)|video\/(?:mp4|webm)|text\/(?:css|vtt))$/;

/** A stylesheet can import itself; stop long before that costs anything. */
const MAX_IMPORT_DEPTH = 4;
const MAX_IMPORTS = 200;

/** Stand-in origin for paths inside the book. */
export const BOOK_ORIGIN = "https://epub.invalid";

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Resolve a reference against a file in the book. Null when it points outside the archive. */
export function resolveBookPath(raw: string, baseUrl: string): { path: string; hash: string } | null {
  try {
    const url = new URL(raw.trim(), new URL(baseUrl, BOOK_ORIGIN));
    return url.origin === BOOK_ORIGIN
      ? { path: decode(url.pathname), hash: decode(url.hash.slice(1)) }
      : null;
  } catch {
    return null;
  }
}

/** The book's own claim counts only when it names a type we know. */
export function assetType(path: string, declared?: string): string {
  const claimed = declared?.toLowerCase().split(";")[0]?.trim().replace("image/jpg", "image/jpeg");
  if (claimed && (BLOB_SAFE.test(claimed) || claimed === "image/svg+xml")) {
    return claimed;
  }
  const extension = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase() ?? "";
  return TYPES[extension] ?? "application/octet-stream";
}

/**
 * Files of one open book. Blob URLs live on the app origin, so only passive formats get one;
 * SVG and anything unknown become `data:` URLs, which browsers won't open as a page.
 */
export class EpubAssets {
  private readonly urls = new Map<string, Promise<string | null>>();
  private readonly blobs = new Set<string>();
  private disposed = false;
  private imports = 0;

  constructor(
    private readonly zip: () => BookZip | null | undefined,
    private readonly declaredType: (path: string) => string | undefined = () => undefined,
  ) {}

  private entry(path: string): ZipEntry | null {
    const zip = this.disposed ? null : this.zip();
    const name = path.replace(/^\/+/, "");
    if (!zip || !name) {
      return null;
    }
    let decoded = name;
    try {
      decoded = decodeURIComponent(name);
    } catch {
      // a literal % in the file name
    }
    return zip.file(decoded) ?? zip.file(name);
  }

  async text(path: string): Promise<string | null> {
    return (await this.entry(path)?.async("string")) ?? null;
  }

  url(path: string): Promise<string | null> {
    let found = this.urls.get(path);
    if (!found) {
      found = this.create(path).catch(() => null);
      this.urls.set(path, found);
    }
    return found;
  }

  private async create(path: string): Promise<string | null> {
    const type = assetType(path, this.declaredType(path));
    if (type === "text/css") {
      const css = await this.stylesheet(path);
      return css === null ? null : this.blob([css], type);
    }
    const entry = this.entry(path);
    if (!entry) {
      return null;
    }
    return BLOB_SAFE.test(type)
      ? this.blob([await entry.async("uint8array")], type)
      : `data:${type};base64,${await entry.async("base64")}`;
  }

  private blob(parts: Array<BlobPart>, type: string): string | null {
    if (this.disposed) {
      return null;
    }
    const url = URL.createObjectURL(new Blob(parts, { type }));
    this.blobs.add(url);
    return url;
  }

  async stylesheet(path: string, depth = 0): Promise<string | null> {
    const text = await this.text(path);
    return text === null ? null : this.css(text, path, depth);
  }

  /** Point `url(...)` and `@import` at files in the book. Outside addresses become empty. */
  async css(text: string, baseUrl: string, depth = 0): Promise<string> {
    // In-book links have no href, so `:link` rules must match our marker instead.
    const source = text.replaceAll(
      /:(?:any-)?link(?![\w-])/gi,
      ":is(:any-link, [data-rs-link])",
    );
    const pattern =
      /(@import\s+)(?:url\(\s*)?(["']?)([^"')\s;]+)\2\s*\)?|url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi;
    const parts: Array<string | Promise<string>> = [];
    let last = 0;
    for (const match of source.matchAll(pattern)) {
      parts.push(source.slice(last, match.index));
      last = match.index + match[0].length;
      const isImport = Boolean(match[1]);
      const raw = (match[3] ?? match[4] ?? match[5] ?? match[6] ?? "").trim();
      if (!isImport && raw.startsWith("#")) {
        parts.push(match[0]); // SVG paint reference in the same document
        continue;
      }
      if (/^data:(?:image|font|application\/(?:x-)?font)/i.test(raw) && !isImport) {
        parts.push(match[0]);
        continue;
      }
      const target = resolveBookPath(raw, baseUrl);
      let url: Promise<string | null> = Promise.resolve(null);
      if (target && isImport && depth < MAX_IMPORT_DEPTH && this.imports < MAX_IMPORTS) {
        this.imports += 1;
        url = this.imported(target.path, depth + 1);
      } else if (target && !isImport && assetType(target.path) !== "text/css") {
        url = this.url(target.path);
      }
      parts.push(url.then((value) => `${match[1] ?? ""}url("${value ?? "data:,"}")`));
    }
    parts.push(source.slice(last));
    return (await Promise.all(parts)).join("");
  }

  /** Not cached: a stylesheet that imports itself would wait for its own promise. */
  private async imported(path: string, depth: number): Promise<string | null> {
    const css = await this.stylesheet(path, depth);
    return css === null ? null : this.blob([css], "text/css");
  }

  dispose(): void {
    this.disposed = true;
    for (const url of this.blobs) {
      URL.revokeObjectURL(url);
    }
    this.blobs.clear();
    this.urls.clear();
  }
}
