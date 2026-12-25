"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnnotationsDelta } from "@/hooks/use-annotations";
import { readerApi } from "@/components/reader/reader-api";
import type { PlaceSaveQueue } from "@/components/reader/reader-save-queue";
import { SYNC_POLL_MS, ensureDeviceRegistered, readStoredDeviceId } from "@/lib/device";
import { formatPlaceLabel, positionFromUnknown, samePlace } from "@/lib/progress";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";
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
  position: ProgressPosition;
  label: string;
  deviceLabel: string;
};

type Synced<T> = Array<T & { deletedAt: string | null; bookId: string }>;
type SyncPayload = {
  cursor: number;
  /** More rows are waiting: ask again with `cursor`. */
  hasMore?: boolean;
  progress: Array<SyncProgressRow>;
  highlights: Synced<Highlight>;
  bookmarks: Synced<Bookmark>;
  notes: Synced<Note>;
};

/** "From now on": returns no rows, only the current cursor. */
const SINCE_NOW = 2_147_483_647;

/** The place another device moved to since we last heard from the server, or null (D092). */
export function placeFromOtherDevice(
  row: SyncProgressRow,
  args: {
    selfDeviceId: string | null;
    known: ProgressPayload | null;
    live: ProgressPosition | null;
  },
): ProgressPosition | null {
  const { selfDeviceId, known, live } = args;
  // Without a known self id we would blame the user's own device.
  if (!selfDeviceId || !row.lastDeviceId || row.lastDeviceId === selfDeviceId) {
    return null;
  }
  if (known?.syncVersion !== undefined && row.syncVersion <= known.syncVersion) {
    return null;
  }
  const remote = positionFromUnknown(row.currentPosition);
  if (!remote || !live || samePlace(remote, live) || samePlace(remote, known?.currentPosition)) {
    return null;
  }
  return remote;
}

function split<T extends { id: string }>(rows: Synced<T>, bookId: string) {
  const mine = rows.filter((row) => row.bookId === bookId);
  return {
    upsert: mine.filter((row) => !row.deletedAt),
    deleted: mine.filter((row) => row.deletedAt).map((row) => row.id),
  };
}

type Args = {
  bookId: string;
  /** Poll only while the book is open. */
  enabled: boolean;
  queue: PlaceSaveQueue;
  /** Place on this screen, read when a row arrives. */
  getLive: () => ProgressPosition | null;
  onAnnotations: (delta: AnnotationsDelta) => void;
};

/** Register this browser and poll GET /sync while the book is open (D051, D082, D092). */
export function useSyncPoll({ bookId, enabled, queue, getLive, onAnnotations }: Args) {
  const [banner, setBanner] = useState<OtherDeviceBanner | null>(null);
  /** Last place offered, so a dismissed notice doesn't come back for the same place. */
  const offered = useRef<ProgressPosition | null>(null);
  const latest = useRef({ getLive, onAnnotations });

  useEffect(() => {
    latest.current = { getLive, onAnnotations };
  }, [getLive, onAnnotations]);

  const offer = useCallback((position: ProgressPosition, deviceLabel?: string | null) => {
    if (samePlace(position, latest.current.getLive()) || samePlace(position, offered.current)) {
      return;
    }
    offered.current = position;
    setBanner({
      position,
      label: formatPlaceLabel(position),
      deviceLabel: deviceLabel?.trim() || "another device",
    });
  }, []);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    let busy = false;
    let registered = false;
    // Kept per open book, in memory: tabs must not consume each other's changes.
    let cursor = queue.getState().lastSaved?.syncVersion ?? SINCE_NOW;

    const apply = (payload: SyncPayload) => {
      for (const row of payload.progress) {
        if (row.bookId !== bookId) {
          continue;
        }
        const remote = placeFromOtherDevice(row, {
          selfDeviceId: readStoredDeviceId(),
          known: queue.getState().lastSaved,
          live: latest.current.getLive(),
        });
        if (remote) {
          offer(remote, row.lastDeviceLabel);
          queue.noteServer({
            ...row,
            currentPosition: remote,
            furthestPosition: positionFromUnknown(row.furthestPosition) ?? remote,
          });
        }
      }
      const highlights = split(payload.highlights, bookId);
      const bookmarks = split(payload.bookmarks, bookId);
      const notes = split(payload.notes, bookId);
      if (
        [highlights, bookmarks, notes].some(({ upsert, deleted }) => upsert.length || deleted.length)
      ) {
        latest.current.onAnnotations({
          highlightsUpsert: highlights.upsert,
          highlightDeletedIds: highlights.deleted,
          bookmarksUpsert: bookmarks.upsert,
          bookmarkDeletedIds: bookmarks.deleted,
          notesUpsert: notes.upsert,
          noteDeletedIds: notes.deleted,
        });
      }
    };

    const tick = async () => {
      if (busy || cancelled || document.visibilityState === "hidden") {
        return;
      }
      busy = true;
      try {
        if (!registered || !readStoredDeviceId()) {
          await ensureDeviceRegistered();
          registered = true;
        }
        let more = true;
        while (more) {
          const payload = await readerApi<SyncPayload>(`/sync?since=${cursor}`);
          if (cancelled) {
            return;
          }
          // A cursor that doesn't move would ask forever.
          more = payload.hasMore === true && payload.cursor > cursor;
          cursor = payload.cursor;
          apply(payload);
        }
      } catch {
        // Offline, signed out or no device yet: the next tick tries again.
      } finally {
        busy = false;
      }
    };

    void tick();
    const timer = setInterval(() => void tick(), SYNC_POLL_MS);
    const onVisible = () => void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [bookId, enabled, offer, queue]);

  const dismissBanner = useCallback(() => setBanner(null), []);
  return { banner, dismissBanner, offer };
}
