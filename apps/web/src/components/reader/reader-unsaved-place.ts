import { positionFromUnknown, samePlace } from "@/lib/progress";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";

/** A place the server hasn't confirmed yet, kept in this browser until it does. */
export type UnsavedPlace = {
  id: string;
  position: ProgressPosition;
  intentional: boolean;
  raiseFurthest: boolean;
  preserveFurthest: boolean;
  /** Server version this place was read on top of; null = the book had no saved place. */
  base: string | null;
  savedAt: number;
};

const unsavedKey = (bookId: string) => `readshelf.unsavedPlace.${bookId}`;
const lastPlaceKey = (bookId: string) => `readshelf.lastPlace.${bookId}`;

export function progressVersion(progress: ProgressPayload | null): string | null {
  return progress ? String(progress.syncVersion ?? progress.updatedAt) : null;
}

function readJson(key: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Storage blocked or full: the live reader still retries.
  }
}

export function readUnsavedPlace(bookId: string): UnsavedPlace | null {
  const raw = readJson(unsavedKey(bookId));
  const position = positionFromUnknown(raw?.position);
  if (!raw || !position || typeof raw.id !== "string" || typeof raw.savedAt !== "number") {
    return null;
  }
  return {
    id: raw.id,
    position,
    intentional: raw.intentional === true,
    raiseFurthest: raw.raiseFurthest !== false,
    preserveFurthest: raw.preserveFurthest === true,
    base: typeof raw.base === "string" ? raw.base : null,
    savedAt: raw.savedAt,
  };
}

export function writeUnsavedPlace(bookId: string, place: UnsavedPlace) {
  write(unsavedKey(bookId), place);
}

/** Only the tab that wrote the record may clear it. */
export function clearUnsavedPlace(bookId: string, id: string | null) {
  if (id && readUnsavedPlace(bookId)?.id === id) {
    write(unsavedKey(bookId), null);
  }
}

/** Last place any tab of this browser saved, so another tab isn't called "another device". */
export function rememberOwnPlace(bookId: string, position: ProgressPosition) {
  write(lastPlaceKey(bookId), position);
}

export function isOwnPlace(bookId: string, position: ProgressPosition): boolean {
  return samePlace(positionFromUnknown(readJson(lastPlaceKey(bookId))), position);
}

/** False when the server already has this place or a newer one. */
export function shouldResendPlace(
  unsaved: UnsavedPlace,
  server: ProgressPayload | null,
  selfDeviceId: string | null,
): boolean {
  if (!server || progressVersion(server) === unsaved.base) {
    return true;
  }
  if (samePlace(server.currentPosition, unsaved.position)) {
    return false;
  }
  // Auto-saves only ever move forward, so repeating our own is harmless.
  if (!unsaved.intentional && selfDeviceId && server.lastDeviceId === selfDeviceId) {
    return true;
  }
  return Date.parse(server.updatedAt) < unsaved.savedAt;
}
