import { inflateRawSync } from "node:zlib";
import { ExtractError } from "./errors.js";

/**
 * A small, defensive ZIP reader for EPUBs. It reads only the directory up front, then unpacks single
 * entries on demand. Sizes written in the file are hints: the real output is capped while inflating.
 */
const MAX_ENTRIES = 10_000;
const MAX_DIRECTORY_BYTES = 8 * 1024 * 1024;
const MAX_DECLARED_BYTES = 300 * 1024 * 1024; // whole book once unpacked (the browser has to cope with it too)
const MAX_UNPACKED_BYTES = 64 * 1024 * 1024; // what we really unpack here: chapters and package files
const MAX_RATIO = 100; // XHTML packs about 3-10x
const RATIO_FREE_BYTES = 1024 * 1024; // small entries may pack better than that

type ZipEntry = { method: number; encrypted: boolean; packedSize: number; declaredSize: number; offset: number };

const damaged = () => new ExtractError("FILE_UNREADABLE", "This EPUB file is damaged and can't be opened.");
const tooLarge = () => new ExtractError("FILE_TOO_COMPLEX", "This EPUB is too large once unpacked.");

export class ZipReader {
  readonly #bytes: Buffer;
  readonly #entries = new Map<string, ZipEntry>();
  #unpackedBytes = 0;

  constructor(bytes: Uint8Array) {
    this.#bytes = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength); // a view, not a copy
    try {
      this.#readDirectory();
    } catch (error) {
      throw error instanceof ExtractError ? error : damaged(); // reads past the end throw RangeError
    }
  }

  has(path: string): boolean {
    return this.#entries.has(path);
  }

  packedSize(path: string): number {
    return this.#entries.get(path)?.packedSize ?? 0;
  }

  /** Unpack one entry, or null when it isn't in the archive. Never yields more than `maxBytes`. */
  read(path: string, maxBytes: number): Uint8Array | null {
    const entry = this.#entries.get(path);
    if (!entry) {return null;}
    if (entry.encrypted) {
      throw new ExtractError("FILE_ENCRYPTED", "This EPUB is password-protected, so it can't be read here.");
    }
    const limit = Math.min(
      maxBytes,
      MAX_UNPACKED_BYTES - this.#unpackedBytes,
      Math.max(RATIO_FREE_BYTES, entry.packedSize * MAX_RATIO),
    );
    if (entry.declaredSize > limit) {throw tooLarge();}
    const data = this.#unpack(entry, limit);
    this.#unpackedBytes += data.length;
    return data;
  }

  #unpack(entry: ZipEntry, limit: number): Uint8Array {
    const packed = this.#packedData(entry);
    if (entry.method === 0) {
      if (packed.length > limit) {throw tooLarge();}
      return packed;
    }
    if (entry.method !== 8) {throw damaged();}
    if (limit < 1) {throw tooLarge();}
    try {
      // With an honest size the output fits one buffer, so nothing is joined or copied.
      const chunkSize = Math.max(16 * 1024, entry.declaredSize + 1);
      return inflateRawSync(packed, { maxOutputLength: limit, chunkSize });
    } catch (error) {
      throw (error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE" ? tooLarge() : damaged();
    }
  }

  #packedData(entry: ZipEntry): Buffer {
    const b = this.#bytes;
    if (entry.offset + 30 > b.length || b.readUInt32LE(entry.offset) !== 0x04_03_4b_50) {throw damaged();}
    const start = entry.offset + 30 + b.readUInt16LE(entry.offset + 26) + b.readUInt16LE(entry.offset + 28);
    if (start + entry.packedSize > b.length) {throw damaged();}
    return b.subarray(start, start + entry.packedSize);
  }

  #readDirectory(): void {
    const b = this.#bytes;
    let { count, at } = this.#findDirectory();
    if (count > MAX_ENTRIES) {throw tooLarge();}
    const directoryStart = at;
    let declaredTotal = 0;
    for (; count > 0; count--) {
      if (b.readUInt32LE(at) !== 0x02_01_4b_50) {throw damaged();}
      const flags = b.readUInt16LE(at + 8);
      const nameEnd = at + 46 + b.readUInt16LE(at + 28);
      const extraEnd = nameEnd + b.readUInt16LE(at + 30);
      const next = extraEnd + b.readUInt16LE(at + 32);
      if (next > b.length) {throw damaged();}
      if (next - directoryStart > MAX_DIRECTORY_BYTES) {throw tooLarge();}
      const entry: ZipEntry = {
        method: b.readUInt16LE(at + 10),
        encrypted: (flags & 1) !== 0,
        packedSize: b.readUInt32LE(at + 20),
        declaredSize: b.readUInt32LE(at + 24),
        offset: b.readUInt32LE(at + 42),
      };
      this.#applyZip64(entry, nameEnd, extraEnd);
      declaredTotal += entry.declaredSize;
      if (declaredTotal > MAX_DECLARED_BYTES) {throw tooLarge();}
      this.#entries.set(b.toString((flags & 0x8_00) === 0 ? "latin1" : "utf8", at + 46, nameEnd), entry);
      at = next;
    }
  }

  /** The end record sits in the last 64 KB. Zip64 archives keep the real numbers in a second record. */
  #findDirectory(): { count: number; at: number } {
    const b = this.#bytes;
    const last = b.length - 22;
    for (let end = last; end >= 0 && end >= last - 0xff_ff; end--) {
      if (b.readUInt32LE(end) !== 0x06_05_4b_50) {continue;}
      const count = b.readUInt16LE(end + 10);
      const at = b.readUInt32LE(end + 16);
      const isZip64 = (count === 0xff_ff || at === 0xff_ff_ff_ff) && end >= 20 && b.readUInt32LE(end - 20) === 0x07_06_4b_50;
      if (!isZip64) {return { count, at };}
      const record = readUInt64(b, end - 12);
      if (b.readUInt32LE(record) !== 0x06_06_4b_50) {throw damaged();}
      return { count: readUInt64(b, record + 32), at: readUInt64(b, record + 48) };
    }
    throw damaged();
  }

  #applyZip64(entry: ZipEntry, from: number, to: number): void {
    const isLarge = (value: number) => value === 0xff_ff_ff_ff;
    if (![entry.declaredSize, entry.packedSize, entry.offset].some(isLarge)) {return;}
    const b = this.#bytes;
    for (let at = from; at + 4 <= to; at += 4 + b.readUInt16LE(at + 2)) {
      if (b.readUInt16LE(at) !== 1) {continue;}
      let field = at + 4;
      const next = () => readUInt64(b, (field += 8) - 8);
      if (isLarge(entry.declaredSize)) {entry.declaredSize = next();}
      if (isLarge(entry.packedSize)) {entry.packedSize = next();}
      if (isLarge(entry.offset)) {entry.offset = next();}
      return;
    }
  }
}

function readUInt64(b: Buffer, at: number): number {
  return Number(b.readBigUInt64LE(at));
}
