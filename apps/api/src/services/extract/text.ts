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

export function decodeEntities(text: string): string {
  return text.replaceAll(/&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      if (Number.isFinite(code) && code >= 0 && code <= 0x10_ff_ff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return match;
        }
      }
      return match;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/** Steps 3–4 of the rule — shared by server and browser. */
export function normalizeAndCount(text: string): number {
  // In JavaScript, \s already includes the non-breaking space (U+00A0) and other Unicode spaces.
  const normalized = text.replaceAll(/\s+/g, " ").trim();
  return Array.from(normalized).length; // code points, not UTF-16 units
}

/** Steps 1–4 for an XHTML chapter string. */
export function countXhtmlChars(xhtml: string): number {
  const body = xhtml
    .replaceAll(/<head[\s\S]*?<\/head>/gi, " ")
    .replaceAll(/<script[\s\S]*?<\/script>/gi, " ")
    .replaceAll(/<style[\s\S]*?<\/style>/gi, " ")
    .replaceAll(/<!--[\s\S]*?-->/g, " ")
    .replaceAll(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replaceAll(/<[^>]+>/g, " ");
  return normalizeAndCount(decodeEntities(body));
}
