# Sync

Cross-device synchronization behaviour (Phase 6). Decisions: D048–D052, refined by D082, D083, D091, D092.

## Goal

One user’s progress, annotations, and reading settings stay consistent across registered devices when online. Deep offline queues are Phase 7 (later).

## Devices (D048)

- Each browser/app install can register as a **device** (id, label, lastSeen).
- User can list devices; revoke supported later.
- Mutations may record `deviceId` for debugging.

## What syncs (D049)

| Syncs | Does not sync via event/sync API |
|---|---|
| Progress (current + furthest) | PDF/EPUB file bytes (object storage + presigned GET) |
| Highlights, bookmarks, notes | |
| Reading settings (global + per-book) | |

## Conflict rules (D050)

### Progress — two fields

| Field | Rule | User meaning |
|---|---|---|
| `currentPosition` | **LWW** across devices on accepted writes | Open book here |
| `furthestPosition` | **High-water** (max only) for auto-save/sync/logs; explicit Save sets it (D108) | Library % / completion — never shrinks on re-read unless the reader saves there |

### Writing `currentPosition` (D050 guard)

| Trigger | May set current backward? |
|---|---|
| Auto-save (debounce / tab flush) | **No** — forward-only vs last saved current |
| **Save progress** button | **Yes** — exact position (intentional Netflix-style) |
| Explicit nav we treat as intentional (e.g. TOC jump) | **Yes** — to that target |

Example:

1. Phone at furthest 90, current 90  
2. Accidental scroll to 40 → auto-save does **not** set current to 40  
3. User intentionally re-reads; on page 50 hits **Save progress** → `currentPosition = 50` and `furthestPosition = 50` (D108); library % follows the save
4. Stale laptop later **auto-saves** current 40 → **rejected** by the forward-only rule (40 is behind saved current 50). If the laptop user deliberately presses **Save progress** on 40, that write is accepted and wins — the server's accept order decides, not device clocks (D083)
5. Another device's auto-save can only raise furthest from there (`max` with the reported position); it never lowers the saved point. Only another explicit Save moves it back.

### Paper log behind current (D091)

A paper log behind `currentPosition` only moves current back when the user ticks "Also move my reading position back". Otherwise the log is saved and current stays put. A log ahead of current moves it forward. Furthest is always max-only for logs (D091, D108).

### While a book is open on this device (D092)

| Change from another device | What the open reader does |
|---|---|
| Newer `currentPosition` that differs from the open page | Small banner: "You reached page 90 on Phone · Jump there" (or "via 'Notion sync'" when a script set it with an API key, D098) — no automatic jump |
| Highlights, bookmarks, notes | Appear in place |
| Reading settings | Applied next time the book opens (no reflow mid-read) |

This device's auto-saves behind the newer current are ignored (forward-only, D083) — not shown as an error. **Save progress** here is intentional and wins.

### Annotations

- Per highlight/bookmark (incl. label edits, D093)/note: **LWW** on `updatedAt` (server)
- Delete: soft delete / tombstone; newer delete wins over older edit

### Not used in V1

- CRDTs
- Manual “pick laptop or phone” UI

## How updates move (D051–D052)

```
Device A: REST POST/PATCH (idempotency key) → updates state + event
Device B: GET /sync?since=N → applies changes → new cursor
```

- **Cursor = per-user change counter (D082):** every synced write stamps the row with the user's next number (`syncVersion`). `GET /sync?since=N` returns rows with a higher number — including tombstones — plus the new cursor. Numbers follow commit order per user, so nothing is missed or sent twice

- **V1 transport:** polling while app/reader active  
- **Later:** SSE push (P002)  
- Save-status UI (Pending/Saving/Saved) is **local write acknowledgment**, not the sync poll timer

## Idempotency

Retries use the same idempotency key (D045) so sync + flaky networks don’t duplicate rows. Keys are stored in IdempotencyRecord (D087).
