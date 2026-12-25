/**
 * The shared character-count rule for EPUB positions (D084, P009).
 *
 * Server (here) and browser (reader, step 2) MUST count the same way, or progress % drifts.
 * Rule v1:
 *   1. Take the chapter's visible body text (drop <head>, <script>, <style>, and all tags).
 *   2. Decode HTML entities.
 *   3. Collapse every run of whitespace (incl. non-breaking space) to one space, then trim.
 *   4. Count Unicode code points (so emoji / non-Latin scripts count as one each).
 * The browser applies steps 3–4 to the chapter body's textContent.
 *
 * Everything here is linear in the input: chapters are untrusted, and backtracking regexes let a
 * tiny file block for seconds. Chapters are edited in place as UTF-16 units, so memory stays flat.
 */
export const CHAR_COUNT_RULE_VERSION = 1;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  shy: "­",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  copy: "©",
  reg: "®",
  trade: "™",
  eacute: "é",
};

/** The named entity's text, or undefined when we don't know it (it then counts as written). */
function namedEntity(name: string): string | undefined {
  const key = name.toLowerCase();
  return Object.hasOwn(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : undefined;
}

export function decodeEntities(text: string): string {
  return text.replaceAll(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      return code <= MAX_CODE_POINT ? String.fromCodePoint(code) : match;
    }
    return namedEntity(body) ?? match;
  });
}

/** Steps 3–4 of the rule — shared by server and browser. */
export function normalizeAndCount(text: string): number {
  const counter = new CharCounter();
  for (let i = 0; i < text.length; i++) {counter.add(text.charCodeAt(i));}
  return counter.count;
}

/** Steps 1–4 for an XHTML chapter string. */
export function countXhtmlChars(xhtml: string): number {
  const units = new Uint16Array(xhtml.length);
  for (let i = 0; i < xhtml.length; i++) {units[i] = xhtml.charCodeAt(i);}
  return countUnits(units);
}

/** Steps 1–4 for a chapter's raw UTF-8 bytes, without ever building the whole chapter as a string. */
export function countXhtmlBytes(bytes: Uint8Array): number {
  const units = new Uint16Array(bytes.length + 1); // UTF-8 never decodes to more units than bytes
  const decoder = new TextDecoder("utf-8");
  let length = 0;
  const append = (text: string) => {
    for (let i = 0; i < text.length; i++) {units[length++] = text.charCodeAt(i);}
  };
  for (let at = 0; at < bytes.length; at += DECODE_CHUNK) {
    append(decoder.decode(bytes.subarray(at, at + DECODE_CHUNK), { stream: true }));
  }
  append(decoder.decode());
  return countUnits(units.subarray(0, length));
}

const DECODE_CHUNK = 64 * 1024;
const MAX_CODE_POINT = 0x10_ff_ff;
const [LT, GT, AMP, SEMI, HASH, SPACE] = [0x3c, 0x3e, 0x26, 0x3b, 0x23, 0x20];

/** Edits `units` in place. The order of the passes is part of rule v1. */
function countUnits(units: Uint16Array): number {
  let rest = units;
  rest = replaceBlocks(rest, "<head", "</head>", "space");
  rest = replaceBlocks(rest, "<script", "</script>", "space");
  rest = replaceBlocks(rest, "<style", "</style>", "space");
  rest = replaceBlocks(rest, "<!--", "-->", "space");
  rest = replaceBlocks(rest, "<![cdata[", "]]>", "content", true);
  return countVisible(rest);
}

/** Replace every open…close block (shortest match) by a space, or by its content. */
function replaceBlocks(
  units: Uint16Array,
  open: string,
  close: string,
  replaceWith: "space" | "content",
  upperCaseOnly = false,
): Uint16Array {
  let write = 0;
  let copied = 0; // everything before this index is already written or dropped
  const keep = (from: number, to: number) => {
    if (write !== from) {units.copyWithin(write, from, to);}
    write += to - from;
  };
  for (let start = find(units, open, 0, upperCaseOnly); start !== -1; start = find(units, open, copied, upperCaseOnly)) {
    const contentStart = start + open.length;
    const contentEnd = find(units, close, contentStart, upperCaseOnly);
    if (contentEnd === -1) {break;} // no later block can close either
    keep(copied, start);
    if (replaceWith === "content") {keep(contentStart, contentEnd);}
    else {units[write++] = SPACE;}
    copied = contentEnd + close.length;
  }
  if (copied === 0) {return units;}
  keep(copied, units.length);
  return units.subarray(0, write);
}

/** Index of an ASCII marker (given in lower case) at or after `from`, or -1. Letters match any case. */
function find(units: Uint16Array, marker: string, from: number, upperCaseOnly: boolean): number {
  const first = marker.charCodeAt(0);
  for (let at = from; at < units.length; at++) {
    if (units[at] !== first) {continue;} // a plain loop: indexOf is slow when matches are dense
    let matched = 1;
    while (matched < marker.length) {
      const unit = units[at + matched]!;
      const wanted = marker.charCodeAt(matched);
      const isLetter = wanted >= 0x61 && wanted <= 0x7a;
      const same = isLetter ? unit === wanted - 32 || (!upperCaseOnly && unit === wanted) : unit === wanted;
      if (!same) {break;}
      matched++;
    }
    if (matched === marker.length) {return at;}
  }
  return -1;
}

/** Count what is left once tags become spaces and entities are decoded. */
function countVisible(units: Uint16Array): number {
  const counter = new CharCounter();
  let moreTags = true;
  for (let i = 0; i < units.length; i++) {
    const unit = units[i]!;
    if (unit === LT && moreTags && units[i + 1] !== GT) {
      const end = units.indexOf(GT, i + 1);
      if (end === -1) {moreTags = false;} // unclosed: this and every later "<" is plain text
      else {
        counter.add(SPACE);
        i = end;
        continue;
      }
    }
    if (unit === AMP) {
      const end = entityEnd(units, i);
      const code = end === -1 ? null : entityCode(units, i, end);
      if (code !== null) {
        counter.add(code);
        i = end;
        continue;
      }
    }
    counter.add(unit);
  }
  return counter.count;
}

const isDigit = (unit: number) => unit >= 0x30 && unit <= 0x39;
const isLetterUpTo = (unit: number, lastLower: number) => (unit | 0x20) >= 0x61 && (unit | 0x20) <= lastLower && unit < 0x80;

/** Index of the ";" that ends a well-formed entity starting at `at`, or -1. */
function entityEnd(units: Uint16Array, at: number): number {
  let i = at + 1;
  let allowed: (unit: number) => boolean;
  if (units[i] === HASH) {
    i++;
    if (((units[i] ?? 0) | 0x20) === 0x78 && units[i]! < 0x80) {
      i++;
      allowed = (unit) => isDigit(unit) || isLetterUpTo(unit, 0x66);
    } else {allowed = isDigit;}
  } else {
    if (!isLetterUpTo(units[i] ?? 0, 0x7a)) {return -1;}
    allowed = (unit) => isDigit(unit) || isLetterUpTo(unit, 0x7a);
  }
  const bodyStart = i;
  while (i < units.length && allowed(units[i]!)) {i++;}
  return i > bodyStart && units[i] === SEMI ? i : -1;
}

/** Code point of the entity in units[at..end], or null when it stays as written. */
function entityCode(units: Uint16Array, at: number, end: number): number | null {
  if (units[at + 1] !== HASH) {
    if (end - at > 32) {return null;} // longer than any name we know
    return namedEntity(String.fromCharCode(...units.subarray(at + 1, end)))?.charCodeAt(0) ?? null;
  }
  const isHex = !isDigit(units[at + 2]!);
  let code = 0;
  for (let i = at + (isHex ? 3 : 2); i < end; i++) {
    const unit = units[i]!;
    code = code * (isHex ? 16 : 10) + (isDigit(unit) ? unit - 0x30 : (unit | 0x20) - 0x57);
    if (code > MAX_CODE_POINT) {return null;}
  }
  return code;
}

/** Steps 3–4 one unit at a time: trims, collapses whitespace, counts a surrogate pair once. */
class CharCounter {
  count = 0;
  #pendingSpace = false;
  #afterHighSurrogate = false;

  add(unit: number): void {
    if (isSpace(unit)) {
      this.#pendingSpace = this.count > 0;
      this.#afterHighSurrogate = false;
      return;
    }
    if (this.#pendingSpace) {
      this.count++;
      this.#pendingSpace = false;
    }
    if (this.#afterHighSurrogate && unit >= 0xdc_00 && unit <= 0xdf_ff) {
      this.#afterHighSurrogate = false;
      return;
    }
    this.count++;
    this.#afterHighSurrogate = unit >= 0xd8_00 && unit <= 0xdb_ff;
  }
}

/** Same set as \s in JavaScript, which includes the non-breaking space (U+00A0). */
function isSpace(unit: number): boolean {
  if (unit < 0x80) {return unit === SPACE || (unit >= 0x09 && unit <= 0x0d);}
  return (
    unit === 0xa0 || unit === 0x16_80 || (unit >= 0x20_00 && unit <= 0x20_0a) || unit === 0x20_28 ||
    unit === 0x20_29 || unit === 0x20_2f || unit === 0x20_5f || unit === 0x30_00 || unit === 0xfe_ff
  );
}
