# API

REST/JSON on **Express**. Error shape (D037):

```json
{ "error": { "code": "EMAIL_NOT_VERIFIED", "message": "Confirm your email first." } }
```

Auth (D042; D098 deferred):
- **V1:** Better Auth **session cookie** only — browser → `/api/*` on the web origin → Next rewrite → Express (D080)
- **Deferred:** personal **API keys** (`Authorization: Bearer`) — design in D098; not shipped in V1. When added: key wins over cookie; read-only keys GET-only; some routes stay session-only

Transport: browser calls **`/api/*` on the web app's own origin**; Next.js rewrites forward to Express (D080). Next.js SSR calls Express directly with the user's cookie.

**Idempotency-Key** header (D045, D087, D122): required for creating, editing and deleting highlights, notes and bookmarks, for `POST offline-log`, for the review changes (D123), and for reading sessions. Same key + same body returns the first successful answer. While the first request runs, copies get 409 `IDEMPOTENCY_IN_PROGRESS`. Failures are never replayed: retry with the same key.

In production every request must come through the web app (403 `DIRECT_ACCESS`, D119). Changes from another origin get 403 `INVALID_ORIGIN`. 409 `LIMIT_REACHED` = a limit from D121.

All REST paths below sit under **`/v1`** (public URL `<web origin>/api/v1/…`).

## Auth (Better Auth mounted on Express)

- Sign up / sign in / sign out / session
- New accounts with Google: `POST /api/auth/sign-in/social` → `GET /api/auth/callback/google`, with terms accepted (D117)
- Email and password: `POST /api/auth/sign-up/email` (header `x-terms-accepted: true`), `/sign-in/email`, `/change-password`. `/link-social` connects Google (D106). No reset or verification emails
- Sign in refused for disabled accounts (`ACCOUNT_DISABLED`, D097)

## Account

| Method | Path | Notes |
|---|---|---|
| GET | `/me` | Name, email, `emailVerified`, library size and limits |
| GET | `/account/auth-methods` | Which sign-in methods this account has and can add |
| POST | `/account/password` | First password for a Google account; needs a session younger than five minutes |
| GET | `/account/sessions` | Signed-in browsers: `{ id, label, createdAt, lastSeenAt, current }` (D122) |
| DELETE | `/account/sessions/:id` | Signs that browser out. 400 `CURRENT_SESSION` for this one |
| DELETE | `/account` | **Session only.** Body `{ "confirmEmail": "user@example.com", "password"?: "…" }`; same-origin request, plus the password or a session younger than five minutes (`REAUTH_REQUIRED` otherwise). Fresh Google flow is bound to the original account. Deletes files/retries failures, cascades user data and revokes sessions (D103). After the User row is gone, a second pass deletes everything left under `users/<userId>/` (catches uploads that were in flight, D112). Direct public Better Auth delete endpoint is disabled. |

## API keys (D098) — **deferred post-V1**

Not mounted. Design: `GET/POST/DELETE /api-keys` (session only) when/if keys ship. `ApiKey` table may already exist from the M5 migration.

## Devices (session only)

| Method | Path | Notes |
|---|---|---|
| GET | `/devices` | List |
| POST | `/devices` | Register or refresh this browser; the newest 50 are kept |
| PATCH | `/devices/:id` | Rename |
| DELETE | `/devices/:id` | Forget the name used in sync messages. Does **not** sign out: use `/account/sessions` |

## Books

| Method | Path | Notes |
|---|---|---|
| GET | `/books` | Library: `hasCover`, `coverUrl` (signed link that stays the same for an hour and works for at least one more; null without a cover); furthest `percentComplete`, saved `currentPosition`, and `progressUpdatedAt` (null without progress) |
| GET | `/books/:id` | Metadata including `hasCover` boolean |
| POST | `/books/upload-request` | Quota check (books + their covers + pending, D112); creates PendingUpload; returns presigned PUT (D088) |
| POST | `/books/finalize` | Copy the upload to a new private key, check the copy, extract totals, create the book (D088, D120). Safe to repeat: 200 with the same book. 503 `UPLOAD_BUSY` = try again shortly with the same `uploadId`. An extracted EPUB cover is stored like an uploaded one (counts toward quota; skipped, not an error, if it would go over). Response `book` includes `hasCover` |
| DELETE | `/books/uploads/:uploadId` | Cancel an unfinished upload and free its space. 204, also when unknown |
| PATCH | `/books/:id` | Edit title/author |
| DELETE | `/books/:id` | Cascade + delete storage object |
| GET | `/books/:id/cover-url` | Owner-only short-lived `{ url, expiresAt }`; 404 `NO_COVER` if absent |
| PUT | `/books/:id/cover` | **D112.** Owner only; upload rate limit. Body = the raw image bytes (any `Content-Type`; the type is sniffed from magic bytes). JPEG/PNG/WebP, max 2 MB. Stored at `users/<userId>/books/<bookId>/cover-<random>.<ext>`; the previous cover object is deleted after the new key is saved. 200 `{ book: { …, hasCover: true } }`. Errors: 400 `COVER_MISSING`, 404 `BOOK_NOT_FOUND` (also other users' books), 409 `QUOTA_EXCEEDED`, 413 `COVER_TOO_LARGE`, 415 `UNSUPPORTED_IMAGE`, 503 `STORAGE_NOT_CONFIGURED` |
| DELETE | `/books/:id/cover` | **D112.** Owner only. Back to the typographic cover; deletes the object. 204, also when there was no cover; 404 `BOOK_NOT_FOUND` |
| GET | `/books/:id/file-url` | Short-lived presigned GET; client downloads the whole file (D085) |

## Progress & sessions

| Method | Path | Notes |
|---|---|---|
| GET | `/books/:id/progress` | current + furthest |
| PUT | `/books/:id/progress` | Auto vs intentional; `raiseFurthest` (default true; false = Skim - D102); `preserveFurthest` (default false; intentional only, keeps the high-water mark - D108); forward-only unless intentional; intentional sets furthest to the saved place |
| POST | `/books/:id/offline-log` | Paper/real-life log: `page` (PDF) or `percent` (EPUB, converted on the server), or `paperPage` with `paperPages` (page in the owner's paper copy; the count is remembered on the book - D114), optional `minutes`, `note`, `date` (`YYYY-MM-DD` in the account timezone; today = now, past day = local noon; future → 400 `INVALID_DATE`); `moveCurrentBack` (default false) — only when true may a log behind current move it back (D091) |
| GET | `/books/:id/offline-logs` | `{ paperPages, logs: [{ id, date, minutes, note, page, paperPage, percent }] }`, newest first, max 200 (D114) |
| PATCH | `/books/:id/offline-logs/:logId` | Any of `page` / `percent` / `paperPage`+`paperPages`, `minutes`, `note`, `date`. A changed place undoes the old one first. Returns `{ progress }`; unknown log → 404 `LOG_NOT_FOUND` (D114) |
| DELETE | `/books/:id/offline-logs/:logId` | Restores the place from before the log if nothing moved it since. Returns `{ progress }` (null = not started) (D114) |
| POST | `/books/:id/sessions` | start (optional `clientSessionKey` UUID for retry-safe idempotency — D109) |
| POST | `/books/:id/sessions/:sessionId/checkpoint` | body `{ sequence }` (monotonic); credits server time; gap &gt; 150s closes at last confirmed (D109) |
| POST | `/books/:id/sessions/:sessionId/end` | end; idempotent if already ended; credits within gap window (D109) |

## Activity (D109)

| Method | Path | Notes |
|---|---|---|
| GET | `/activity/summary` | Today / Mon–Sun week / all-time seconds, streaks, 365-day heatmap; account timezone |
| GET | `/activity/days/:date` | Valid `YYYY-MM-DD` calendar date; per-book browser vs paper seconds (owners see own titles). Impossible dates such as `2026-02-31` return 400 `INVALID_DATE` |
| GET | `/activity/books` | Private saved book progress (D110): `completedBookCount`, `pdfProgress: { savedPages, totalPages, bookCount }`, and `books[]` with `bookId`, `title`, `author`, `format`, `percentComplete`, `completed`, `pdfProgress: { savedPage, totalPages } \| null`. Owner-scoped; `Cache-Control: private, no-store` |
| GET | `/activity/settings` | `readingTimezone`, `shareReadingActivity`, `showcaseEnabled` |
| PATCH | `/activity/settings` | Set timezone (IANA) and/or public activity opt-in (requires showcase on) |
| GET | `/activity/goal` | This year's goal (D129; the year is the reader's own, account timezone): `{ year, goal: { kind, target } \| null, progress: { done, status, behind } \| null }`. `kind`: `books` or `hours`. `done`: books first finished this year, or hours read (app and paper logs) rounded down to one decimal. `status`: `reached`, `on_track`, `behind`; `behind` = whole books or hours short of an even pace over the days already passed. `Cache-Control: private, no-store` |
| PUT | `/activity/goal` | Set or change this year's goal: `{ kind, target }`, a whole number from 1 to 1000 books or 8760 hours. Returns the same shape as GET. Repeating it is harmless, so no Idempotency-Key |
| DELETE | `/activity/goal` | Remove this year's goal. 204, also when there was none |

Public (no auth; `Cache-Control: no-store`):

| Method | Path | Notes |
|---|---|---|
| GET | `/public/showcase/:username/activity` | Heatmap; 404 unless showcase on **and** `shareReadingActivity` |
| GET | `/public/showcase/:username/activity/days/:date` | Redacted day breakdown — titles only for showcase-visible books; others as **Private books**. Impossible calendar dates return 400 `INVALID_DATE` after the sharing gate. Private analytics fields are not included |

## Annotations

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/books/:id/highlights` | |
| PATCH/DELETE | `/highlights/:id` | |
| GET/POST | `/books/:id/bookmarks` | Optional `label` |
| PATCH/DELETE | `/bookmarks/:id` | PATCH edits the label only (D093) |
| GET/POST | `/books/:id/notes` | |
| PATCH/DELETE | `/notes/:id` | |

## Daily review and all highlights (D123, D125)

`highlight` items below hold `id`, `bookId`, `position`, `textSnapshot`, `color`, `createdAt`, `favourite`, `book: { id, title, author, reviewFrequency }` and `notes: [{ id, body }]` (attached notes, oldest first, at most 10). All answers are owner-scoped; the GETs send `Cache-Control: private, no-store`.

| Method | Path | Notes |
|---|---|---|
| GET | `/review/today` | `{ date, hasHighlights, pickedCount, cards }`. The first request of the day (account timezone) picks up to 5; every later request, on any device, returns the same ones. `cards` are highlight items plus `kept` (already gone through today). Discarded and deleted highlights and books set to `never` are left out, without a replacement. `pickedCount: 0` = nothing to pick |
| POST | `/highlights/:id/review` | Body `{ action }`: `keep`, `discard`, `restore` (undo of discard), `favourite`, `unfavourite`. Returns `{ highlight: { id, favourite, discarded, kept } }`; unknown or deleted → 404 `HIGHLIGHT_NOT_FOUND`. Idempotency-Key required |
| PUT | `/books/:id/review-frequency` | Body `{ frequency }`: `normal`, `less`, `never`. Returns `{ book: { id, reviewFrequency } }`; 404 `BOOK_NOT_FOUND`. Idempotency-Key required |
| GET | `/highlights` | Every book, newest first, 50 per page: `{ highlights, nextCursor }`. Pass `cursor=<nextCursor>` for the next page (null = last page; 400 `INVALID_CURSOR`). Filters, all optional and combined: `q` (max 200 characters; every word must be in the text or an attached note), `color`, `bookId`, `favourite=true` |
| GET | `/highlights/books` | `{ books: [{ id, title, highlightCount, reviewFrequency }] }`: books with at least one highlight, by title |

## Export highlights and notes (D124)

| Method | Path | Notes |
|---|---|---|
| GET | `/books/:id/export?format=md\|csv` | One book as a file; another user's book → 404 `BOOK_NOT_FOUND` |
| GET | `/export?format=md\|csv` | Every book with something saved, in one file, by title |

Answers are attachments (`Content-Type` `text/markdown` or `text/csv`, UTF-8; `Content-Disposition` with an ASCII name from the title; `Cache-Control: private, no-store`), 30 a minute per account. Deleted items are left out. Highlights are in reading order with colour, place (`Page N` for PDF, `Chapter N` for EPUB; printed page labels and chapter titles aren't stored) and their notes, then page notes and bookmarks. CSV has one row per highlight (with its notes), page note or bookmark under the header `Book,Author,Type,Place,Color,Highlight,Note`, RFC 4180 quoting, a byte order mark, and a leading `\'` on cells that start with `=`, `+`, `-`, `@`, tab or a newline so spreadsheets don't run them.

## Sync

| Method | Path | Notes |
|---|---|---|
| GET | `/sync?since=N` | `N` = user's change counter (D082); returns synced rows with `syncVersion > N`, the new `cursor` and `hasMore`. At most 500 rows of each kind: while `hasMore`, ask again with the new cursor. Deleted rows come without their text (D121) |

## Settings

| Method | Path | Notes |
|---|---|---|
| GET/PUT | `/settings/reading` | Global defaults |
| GET/PUT | `/books/:id/settings` | Per-book override |

## Webhooks (Integrations) — session only in V1 (D098)

On by default (D118). With `WEBHOOKS_ENABLED=false`: `GET /webhooks` returns `enabled: false`, everything else 403 `WEBHOOKS_OFF`.

| Method | Path | Notes |
|---|---|---|
| GET | `/webhooks/event-types` | Event names |
| GET/POST | `/webhooks` | `{ enabled, endpoints }` / create (max per user; HTTPS only; secret shown once, stored encrypted — D081) |
| PATCH/DELETE | `/webhooks/:id` | |
| POST | `/webhooks/:id/rotate-secret` | Both secrets sign for 24 hours |
| POST | `/webhooks/:id/test` | Rate limited |
| GET | `/webhooks/:id/deliveries` | Delivery log |

## Showcase (M6; catalog deferred)

Session:

| Method | Path | Notes |
|---|---|---|
| GET | `/showcase` | Profile flags + username + library books with `showcaseVisible` + % |
| PATCH | `/showcase` | `enabled`, `username` (unique slug) |
| PATCH | `/books/:id/showcase` | `{ visible: boolean }` — per-book opt-in |

Public (no session):

| Method | Path | Notes |
|---|---|---|
| GET | `/public/showcase/:username` | 404 if off/missing; books + progress + covers data only (no highlights, no files) |

## Catalog

Deferred — not mounted in M6.

## Health

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Liveness. The only route the host may call directly |
