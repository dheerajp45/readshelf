"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { SYNC_POLL_MS, ensureDeviceRegistered, readStoredDeviceId } from "@/lib/device";
import { formatPlaceLabel, positionFromUnknown } from '@/lib/progress';
import type { ProgressPosition } from '@/lib/progress';
import type { Bookmark, Highlight, Note } from "@/lib/api";

export type SyncProgressRow = {
  bookId: string;
  currentPosition: unknown;
  furthestPosition: unknown;
  percentComplete: number;
  lastDeviceId: string | null;
  lastDeviceLabel: string | null;
  syncVersion: number;
  updatedAt: string;
};

export type OtherDeviceBanner = {
  bookId: string;
  position: ProgressPosition;
  label: string;
  deviceLabel: string;
};

type SyncPayload = {
  cursor: number;
  progress: Array<SyncProgressRow>;
  highlights: Array<Highlight & { deletedAt: string | null; bookId: string }>;
  bookmarks: Array<Bookmark & { deletedAt: string | null; bookId: string }>;
  notes: Array<Note & { deletedAt: string | null; bookId: string }>;
};

const CURSOR_KEY = "readshelf.syncCursor";

function readCursor(): number {
  try {
    const raw = localStorage.getItem(CURSOR_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeCursor(n: number) {
  try {
    localStorage.setItem(CURSOR_KEY, String(n));
  } catch {
    // ignore
  }
}

type Args = {
  bookId: string | null;
  /** Live position on this device — used to decide if a banner is needed (D092). */
  livePosition: ProgressPosition | null;
  onAnnotations?: (args: {
    highlightsUpsert: Array<Highlight>;
    highlightDeletedIds: Array<string>;
    bookmarksUpsert: Array<Bookmark>;
    bookmarkDeletedIds: Array<string>;
    notesUpsert: Array<Note>;
    noteDeletedIds: Array<string>;
  }) => void;
};

/**
 * Register device + poll GET /sync while the reader (or app) is open (D051, D082, D092).
 */
export function useSyncPoll({ bookId, livePosition, onAnnotations }: Args) {
  const [banner, setBanner] = useState<OtherDeviceBanner | null>(null);
  const liveRef = useRef(livePosition);
  const bookRef = useRef(bookId);
  const onAnnRef = useRef(onAnnotations);
  const selfDeviceId = useRef<string | null>(null);

  useEffect(() => {
    liveRef.current = livePosition;
  }, [livePosition]);
  useEffect(() => {
    bookRef.current = bookId;
  }, [bookId]);
  useEffect(() => {
    onAnnRef.current = onAnnotations;
  }, [onAnnotations]);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    void (async () => {
      try {
        const device = await ensureDeviceRegistered();
        if (cancelled) {return;}
        selfDeviceId.current = device.id;
      } catch {
        // offline / auth — poll will retry after register works
        return;
      }

      const tick = async () => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {return;}
        try {
          if (!readStoredDeviceId()) {
            const device = await ensureDeviceRegistered();
            selfDeviceId.current = device.id;
          }
          const since = readCursor();
          const payload = await api<SyncPayload>(`/sync?since=${since}`);
          writeCursor(payload.cursor);

          const openBookId = bookRef.current;
          if (openBookId) {
            for (const row of payload.progress) {
              if (row.bookId !== openBookId) {continue;}
              // Without a known self id we cannot tell "another device" from our own
              // row — showing a banner here would blame the user's own device.
              if (!selfDeviceId.current) {continue;}
              // A row with no device attribution (or this device) is not "another device".
              if (!row.lastDeviceId || row.lastDeviceId === selfDeviceId.current) {continue;}
              const remote = positionFromUnknown(row.currentPosition);
              const local = liveRef.current;
              if (!remote || !local) {continue;}
              if (JSON.stringify(remote) === JSON.stringify(local)) {continue;}
              setBanner({
                bookId: openBookId,
                position: remote,
                label: formatPlaceLabel(remote),
                deviceLabel: row.lastDeviceLabel?.trim() || "another device",
              });
            }

            const hl = payload.highlights.filter((h) => h.bookId === openBookId);
            const bm = payload.bookmarks.filter((b) => b.bookId === openBookId);
            const nt = payload.notes.filter((n) => n.bookId === openBookId);
            if ((hl.length || bm.length || nt.length) && onAnnRef.current) {
              onAnnRef.current({
                highlightsUpsert: hl.filter((h) => !h.deletedAt),
                highlightDeletedIds: hl.filter((h) => h.deletedAt).map((h) => h.id),
                bookmarksUpsert: bm.filter((b) => !b.deletedAt),
                bookmarkDeletedIds: bm.filter((b) => b.deletedAt).map((b) => b.id),
                notesUpsert: nt.filter((n) => !n.deletedAt),
                noteDeletedIds: nt.filter((n) => n.deletedAt).map((n) => n.id),
              });
            }
          }
        } catch {
          // transient — next tick retries
        }
      };

      await tick();
      timer = setInterval(() => void tick(), SYNC_POLL_MS);
    })();

    return () => {
      cancelled = true;
      if (timer) {clearInterval(timer);}
    };
  }, []);

  return {
    banner,
    dismissBanner: () => setBanner(null),
  };
}
