import { z } from "zod";
import { AppError } from "../errors.js";

/** Highlights per page (D125). */
export const HIGHLIGHTS_PAGE_SIZE = 50;
export const SEARCH_MAX_LENGTH = 200;
const MAX_SEARCH_WORDS = 10;

/**
 * Words to look for, each anywhere in the passage or its notes. Matching word by word also finds
 * text that was selected across a line break. `%`, `_` and `\` are escaped: Prisma passes them on
 * to ILIKE, where they are wildcards.
 */
export function searchWords(query: string): Array<string> {
  return query
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_SEARCH_WORDS)
    .map((word) => word.replaceAll(/[\\%_]/g, String.raw`\$&`));
}

export type HighlightCursor = { createdAt: Date; id: string };

/** Where the next page starts: the last row sent. */
export function encodeCursor({ createdAt, id }: HighlightCursor): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
}

export function decodeCursor(value: string): HighlightCursor {
  const [time = "", id = ""] = Buffer.from(value, "base64url").toString("utf8").split("|");
  const createdAt = new Date(time);
  if (Number.isNaN(createdAt.getTime()) || !z.uuid().safeParse(id).success) {
    throw new AppError(400, "INVALID_CURSOR", "That page isn't available. Load the list again.");
  }
  return { createdAt, id };
}
