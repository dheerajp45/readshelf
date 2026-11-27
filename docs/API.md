# API

REST/JSON on **Express**. Error shape (D037):

```json
{ "error": { "code": "EMAIL_NOT_VERIFIED", "message": "Verify your email to upload." } }
```

Auth (D042, D098):
- **Web app:** Better Auth **session cookie**
- **Scripts:** personal **API key** in `Authorization: Bearer <key>` — never in the URL. If a key is present, any cookie is ignored. Read-only keys can only call GET; some routes are **session-only** (marked below) and refuse every key
- Key errors (sketch): unknown/revoked → 401 `API_KEY_INVALID`; expired → 401 `API_KEY_EXPIRED`; read-only key on a write → 403 `INSUFFICIENT_SCOPE`; session-only route → 403 `SESSION_REQUIRED`

Transport: the browser calls **`/api/*` on the web app's own origin**; Next.js rewrites forward to Express (D080). Next.js server code (SSR) calls Express directly, forwarding the user's cookie. Scripts use the same public base URL: **`<web origin>/api/v1/…`** (D098). No cross-site browser access with keys (CORS closed).

Mutating requests: **Idempotency-Key** header (D045), stored in IdempotencyRecord (D087) — required for key-based requests too.

All REST paths below sit under **`/v1`** (public URL `<web origin>/api/v1/…`, D098). Sketches only — exact paths freeze at implement.

## Auth (Better Auth mounted on Express)

- Sign up / sign in / sign out / session
- Email verify link + password reset — console link in local dev; real email via Gmail SMTP in production (D086)
- Sign in refused for disabled accounts (`ACCOUNT_DISABLED`, D097)

## Account

| Method | Path | Notes |
|---|---|---|
| DELETE | `/account` | **Session only.** Self-serve deletion (D094): body has the current password (rate limited like login); deletes storage objects, then the User row (cascade, incl. API keys), then all sessions. May be Better Auth's built-in delete-user endpoint with a hook that deletes storage first |

## API keys (D098) — session only

| Method | Path | Notes |
|---|---|---|
| GET | `/api-keys` | List: name, prefix + last 4, level, created, last used, expires, revoked |
| POST | `/api-keys` | Create: `name`, `scope` (`read` \| `read_write`), `expiresInDays` (30/90/365 or never; default 90). Needs verified email; max keys per user (P018). Returns the full key **once** |
| DELETE | `/api-keys/:id` | Revoke — takes effect on the next request |

## Devices (session only, D098)

| Method | Path | Notes |
|---|---|---|
| GET | `/devices` | List |
| PATCH | `/devices/:id` | Rename |
| DELETE | `/devices/:id` | Revoke |

## Books

| Method | Path | Notes |
|---|---|---|
| GET | `/books` | Library (+ % from furthest) |
| GET | `/books/:id` | Metadata |
| POST | `/books/upload-request` | Requires verified email; quota check (books + pending); creates PendingUpload; returns presigned PUT (D088) |
| POST | `/books/finalize` | Verify pending upload + object size, extract totals, create row (D088) |
| PATCH | `/books/:id` | Edit title/author |
| DELETE | `/books/:id` | Cascade + delete storage object |
| GET | `/books/:id/file-url` | Short-lived presigned GET; client downloads the whole file (D085) |

## Progress & sessions

| Method | Path | Notes |
|---|---|---|
| GET | `/books/:id/progress` | current + furthest |
| PUT | `/books/:id/progress` | Auto vs intentional; `raiseFurthest` (default true; false = Skim — D102); forward-only unless intentional |
| POST | `/books/:id/offline-log` | Paper/real-life log; flag (e.g. `moveCurrentBack`, default false) — only when true may a log behind current move it back (D091) |
| POST | `/books/:id/sessions` | start |
| POST | `/books/:id/sessions/:id/end` | end |

## Annotations

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/books/:id/highlights` | |
| PATCH/DELETE | `/highlights/:id` | |
| GET/POST | `/books/:id/bookmarks` | Optional `label` |
| PATCH/DELETE | `/bookmarks/:id` | PATCH edits the label only (D093) |
| GET/POST | `/books/:id/notes` | |
| PATCH/DELETE | `/notes/:id` | |

## Sync

| Method | Path | Notes |
|---|---|---|
| GET | `/sync?since=N` | `N` = user's change counter (D082); returns synced rows (incl. tombstones) with `syncVersion > N` + new cursor |

## Settings

| Method | Path | Notes |
|---|---|---|
| GET/PUT | `/settings/reading` | Global defaults |
| GET/PUT | `/books/:id/settings` | Per-book override |

## Webhooks (Integrations) — session only in V1 (D098)

| Method | Path | Notes |
|---|---|---|
| GET/POST | `/webhooks` | List/create (max per user; HTTPS only; secret shown once, stored encrypted — D081) |
| PATCH/DELETE | `/webhooks/:id` | |
| POST | `/webhooks/:id/rotate-secret` | Dual-secret window |
| POST | `/webhooks/:id/test` | Rate limited |
| GET | `/webhooks/:id/deliveries` | Delivery log |

## Catalog / showcase (later milestone)

- Catalog list/open (public-domain)
- Showcase profile + opt-in highlights per D006
- Showcase defaults (D095): profile off until the user turns it on; each book shown only after per-book opt-in. Routes, profile address, and covers decided at step 6

## Health

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | Liveness |
