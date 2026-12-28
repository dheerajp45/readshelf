# Database

Conceptual schema for V1. The real models live in `apps/api/prisma/schema.prisma`; each milestone adds its tables in its own migration — do not invent columns that contradict DECISIONS.

All public ids: **UUID**. Soft deletes where sync needs tombstones.

**`apps/api/prisma/schema.prisma` is the source of truth.** First migration: User, Session, Account, Verification, Book, PendingUpload, PendingObjectDelete, ModerationAction. Everything else below arrives with its milestone.

## Core entities

### User
- From Better Auth tables (+ our profile fields if needed)
- `email`, `emailVerified`, sessions; the **password hash lives in Better Auth's `Account` row** (provider `credential`), not on User
- Better Auth also owns `Session` (one row per signed-in browser/device, unique `token`, `expiresAt`) and `Verification` (one-time email-confirm / password-reset tokens). Session and Account cascade on user delete
- `emailVerified` is needed for a public page and webhooks, not for uploads (D117)
- `tosAcceptedAt` (+ ToS version) — ToS acceptance (D011, D068)
- `disabledAt` (+ reason) — repeat-infringer account disable (D068); set only by an owner script (D097); login refused while set
- `showcaseEnabled` — default **false** (D095)
- `showcaseUsername` — unique nullable slug for `/u/:username` (D095, M6)
- `readingTimezone` — nullable IANA zone for activity calendars (D109); UTC fallback until set
- `shareReadingActivity` — default **false**; public heatmap only when true **and** showcase enabled (D109)
- Account deletion (D094): deleting the User row must cascade to every user-owned table (storage objects are deleted first by the server)

### Device
- `id`, `userId`, `label`, `lastSeenAt`, `createdAt`
- List/revoke (D048)

### Book
- `id`, `userId` — **required in milestone 1** (owner's personal upload, cascade on user delete); how catalog books are owned is decided in milestone 6
- `format` (`pdf` | `epub`)
- `storageKey` (unique; where the file sits in the bucket — never sent to the browser), `byteSize`, `mimeType`
- `title`, `author` (editable; extracted when possible)
- PDF: `totalPages` (**extracted only**, D034)
- EPUB: `spineCharCounts` (integer array, one per spine item in reading order) + `totalChars` (**extracted only**, D034 / D084)
- `coverStorageKey` optional
- `rightsAcknowledgedAt` — user confirmed they may store this file (upload acknowledgement, D068; exact shape at implement)
- `showcaseVisible` — default **false**; book appears on the public showcase only when true (D095)
- `createdAt`, `updatedAt`
- `reviewFrequency` (`normal` | `less` | `never`, default `normal`): how often its highlights come up in the daily review (D123)
- `paperPages` (nullable): page count of the owner's paper copy, used only to log by its page numbers; never `totalPages` (D034, D114)
- `finishedAt` (nullable): when the furthest point first reached the end (D129; same 100% rule as the library). Set by auto-save, Save progress and paper logs (a log uses its own date). Moving back never clears it; editing or deleting the paper log that set it corrects it. Not sent to the browser
  - Books already at 100% when the column was added got their progress `updatedAt`: a best guess that can be later than the true day

### PendingUpload (D088)
- `id`, `userId`, `storageKey` (unique), `format`, `declaredSize`, `fileName` (title fallback when the file has no metadata), `rightsAcknowledgedAt` (copied to the Book), `expiresAt` (≈ 15 min), `createdAt`
- Counts toward the user's quota until finalized or expired
- Finalize turns it into a Book (same transaction); cleanup job deletes expired rows + their objects

### PendingObjectDelete (D088, D094)
- `id`, `storageKey` (unique), `attempts`, `lastError`, `nextAttemptAt`, `createdAt`
- A storage delete that failed (book delete, account delete, abandoned upload) — the cleanup job retries with backoff
- **No link to User on purpose**, so the retry survives account deletion

### ReadingProgress
- `userId` + `bookId` unique
- `currentPosition` (JSON — PDF: `{ page }`; EPUB: `{ spineIndex, charOffset, cfi }` per D084)
- `furthestPosition` (same shape; compared by page for PDF, by `spineIndex + charOffset` for EPUB)
- `percentComplete` derived or stored from furthest
- `lastDeviceId` optional — device that last set `currentPosition` (names the device in the D092 banner); `lastApiKeyId` optional when a script set it instead (D098)
- `updatedAt` (server; LWW for current)

### Highlight
- `id`, `userId`, `bookId`
- position payload (PDF page+rects / EPUB CFI)
- `textSnapshot`, `color` (one of ~4 presets)
- `createdAt`, `updatedAt`, `deletedAt` optional
- `favourite` (default false): the star shared by the daily review and the Highlights page (D123, D125)
- Daily review (D123): `reviewLastShownOn` (`DATE`, the reader's calendar day; rows with today's date are today's set), `reviewTimesShown`, `reviewKept` (gone through since it was last picked), `reviewDiscarded` (never again in the review; stays in the book)
- `favourite` and the review columns are not part of `GET /sync`, so changing them does not bump `syncVersion`

### Bookmark
- `id`, `userId`, `bookId`, position, `label` optional — editable (D093; max length at implement); position not editable
- timestamps + `deletedAt`

### Note
- `id`, `userId`, `bookId`
- `body`, optional `highlightId`, optional free-standing position
- timestamps + `deletedAt`

### ReadingSession
- `id`, `userId`, `bookId`, `deviceId` optional
- `startedAt`, `endedAt`, `durationSeconds`
- `lastConfirmedAt`, `checkpointSeq` — server-credited check-ins (D109)
- `clientSessionKey` — optional UUID; unique per `(userId, clientSessionKey)` for start retries (D109)
- Indexes: `(userId, startedAt)`, `(userId, endedAt)`, `(userId, bookId, startedAt)`

### OfflineLog
- Indexes include `(userId, loggedAt)` for calendar aggregation (D109)
- `previousCurrent`, `previousFurthest`: place before the log, so an edit or delete can undo it; `{ "none": true }` = no progress yet, null = older log (D114)

### ReadingGoal (D129)
- `id`, `userId` (cascade), `year` (the reader's calendar year), `kind` (`books` | `hours`), `target` (whole number), `createdAt`, `updatedAt`
- Unique `(userId, year)`: one goal a year. Progress is worked out on read from `Book.finishedAt`, sessions and paper logs, never stored

### ActivityEvent
- `id` (UUID), `userId`, `bookId` nullable
- `type` (EVENTS.md), `payload` JSON
- `idempotencyKey` optional — reference only; dedupe lives in IdempotencyRecord (D087)
- `createdAt` server time
- `deviceId` optional; `apiKeyId` optional when the write came through an API key (D098)

### IdempotencyRecord (required, D087)
- `userId`, `key`, `requestFingerprint` (method + path + body hash), `responseStatus`, `responseBody`, `createdAt`
- Unique `(userId, key)`; rows deleted after a few days (TTL at implement)
- Same key + different fingerprint → error (`IDEMPOTENCY_KEY_REUSED`)

### Sync columns (D082)
- One change counter per user (column on a user-level row or a small `UserSyncCounter` table)
- `syncVersion` on every synced table: ReadingProgress, Highlight, Bookmark, Note, ReadingSettings
- Each synced write increments the counter in the same transaction and stamps `syncVersion`; tombstones (`deletedAt`) get a new number too

### WebhookEndpoint
- `id`, `userId`, `url`, `secretEncrypted`, `secondarySecretEncrypted` optional (rotation) — AES-256-GCM, key from env (D081)
- `subscribedTypes`[], `enabled`, `createdAt`

### ApiKey (D098)
- `id`, `userId`, `name`
- `keyHash` — SHA-256 of the full key, **unique** (lookup on every request); the key itself is never stored
- `lastFour` (+ prefix) for display
- `scope` (`read` | `read_write`)
- `expiresAt` nullable (null = never), `lastUsedAt` (written at most ~hourly), `revokedAt` nullable, `createdAt`
- Cascades from User (D094)

### WebhookDelivery / Outbox
- Outbox: `id`, `eventId`, `endpointId`, `status` (pending|delivered|failed), `attempts`, `nextAttemptAt`
- DeliveryLog: attempt rows with statusCode, error, `createdAt`

### ReadingSettings
- User global defaults + optional per-book overrides (D026)
- EPUB theme/font/margins; PDF zoom/fit prefs

### OfflineLog, webhook link
- May be represented solely as `offline_log.created` + progress update; optional dedicated table for query UX
- A log behind `currentPosition` moves current back only when the user ticked "move back" (D091)

### ModerationAction (D097)
- `id`, `action` (e.g. `book_removed`, `user_disabled`), `targetUserId`, `targetBookId` optional, `reason`, complaint reference optional, `performedBy`, `createdAt`
- Written only by owner scripts; used to count repeat valid complaints
- **Open (P007):** whether these rows are kept after the user deletes their account (no cascade) — legal question

## Relationships (summary)

```
User 1──* Book
User 1──* PendingUpload
User 1──* Device
User 1──* ReadingGoal (one per year)
Book 1──1 ReadingProgress (per user)
Book 1──* Highlight | Bookmark | Note | ReadingSession
User 1──* WebhookEndpoint
User 1──* ApiKey
User ┄┄* ModerationAction (id only, no foreign key, so records survive account deletion)
ActivityEvent → fan-out Outbox → WebhookEndpoint
```

## Indexes (minimum intent)

- `Book(userId)`
- `ReadingProgress(userId, bookId)` unique
- `ReadingGoal(userId, year)` unique (D129)
- `Highlight(bookId)`, `Highlight(userId, createdAt desc, id desc)` (Highlights page), `Highlight(userId, reviewLastShownOn)` (daily review)
- `ActivityEvent(userId, createdAt)`
- `Outbox(status, nextAttemptAt)`
- Idempotency unique `(userId, key)`
- `(userId, syncVersion)` on each synced table (D082)
- `PendingUpload(userId)`, `PendingUpload(expiresAt)`
- `PendingObjectDelete(nextAttemptAt)`; `Session(userId)`, `Account(userId)`, `Verification(identifier)`
- `ModerationAction(targetUserId)` — count valid complaints per user (D097)
- `ApiKey(keyHash)` unique, `ApiKey(userId)` (D098)
