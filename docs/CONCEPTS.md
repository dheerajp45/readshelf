# Concepts

Phase-wise glossary. Short meanings only. Agents and humans use this while learning.

When a phase introduces new terms, add them here after discussion.

---

## Phase 1 — Product Understanding

| Term | Meaning |
|---|---|
| **MVP / V1** | First shippable product scope we agreed to build (not a toy stub) |
| **Reading activity** | Progress, highlights, bookmarks, notes, sessions |
| **Progressive disclosure** | Keep core UI simple; put power tools (API/webhooks) in Integrations |
| **Catalog** | Free/public-domain sample books we provide |
| **Showcase** | Optional public profile (metadata/progress; safe highlight rules) |
| **Webhook** | Our server POSTs an event to a URL the user configures |
| **Developer API** | Programmatic access separate from the website UI |
| **Offline-first sync** | App works offline and queues changes (deferred from V1) |
| **Manual offline log** | Log progress after **paper / real-life** reading outside our reader (not Wi‑Fi-down in-app) |
| **App offline** | Using our web/PWA with no network (full engine later) |
| **Real-life offline** | Reading a physical copy (or outside the app), then logging it |
| **Safe harbor / takedown** | Process to remove reported content and limit abuse |
| **Presigned URL (preview)** | Temporary link so browser talks to storage without making files public forever |

---

## Phase 2 — Reading Experience

| Term | Meaning |
|---|---|
| **PDF** | Fixed-page document; zoom yes, reflow/fonts mostly no |
| **EPUB** | Reflowable HTML chapters in a package; fonts/themes yes |
| **Spine** | Ordered list of EPUB chapter files |
| **CFI** | Canonical Fragment Identifier — precise pointer inside EPUB text |
| **PDF.js** | Browser library that renders PDF pages |
| **epub.js** | Browser library that renders EPUB chapters |
| **Reader chrome** | Our UI around the engine (toolbar, drawers, FAB, status) |
| **FAB / assist ball** | Floating button that opens reader controls |
| **Text layer** | Invisible/selectable text over a PDF page for selection/search |
| **Debounce** | Wait until user stops moving, then save once |
| **Dirty flag** | “Position changed since last successful save” |
| **Upsert** | Update row if it exists, otherwise insert |
| **Lifecycle flush** | Save on tab hide/close so progress is not lost |
| **Save-status state machine** | Pending → Saving → Saved / Error |
| **Per-book settings override** | This book’s fonts/zoom can differ from global defaults |

---

## Phase 3 — File Management

| Term | Meaning |
|---|---|
| **Object storage** | S3-like bucket for book files (not Postgres) |
| **Bucket** | Named container inside object storage |
| **Object key** | Path/name of a file inside the bucket |
| **Presigned PUT URL** | Short-lived URL allowing the browser to **upload** directly to storage |
| **Presigned GET URL** | Short-lived URL allowing the browser to **download/read** a private file |
| **Direct-to-storage upload** | File bytes go browser → storage; our API only authorizes and finalizes |
| **Proxy upload** | File bytes go browser → our server → storage (breaks on large files / free serverless limits) |
| **Magic bytes** | Real file signature at the start of a file (don’t trust `.pdf` alone) |
| **Content-Type** | Declared MIME type (`application/pdf`, etc.); must still be verified |
| **Metadata** | Title, author, format, size, cover, totals — usually in DB |
| **Quota** | Max file size and max storage bytes per user |
| **Orphan object** | File in storage with no DB book row (or DB row with missing file) |
| **Cascade delete** | Deleting a book also deletes its annotations/progress and storage object |
| **Replace (product)** | Swap the file on an **existing** library row while keeping the same book id (V1: we are **not** doing this) |
| **Duplicate upload** | Same file uploaded twice = **two separate books** in that user’s library |
| **Extraction** | Server/client reads page count / EPUB OPF title from the file itself |
| **MinIO** | Self-hosted S3-compatible storage — originally planned for local dev, dropped (D099) |
| **S3-compatible** | API that works like Amazon S3 (B2, R2, Supabase Storage, MinIO, …) |
| **Password-protected PDF** | PDF that needs a password to open/parse — **blocked in V1** (D035) |
| **DRM-locked EPUB** | EPUB encrypted by a store/DRM scheme — **blocked in V1** (D035) |

---

## Phase 4 — Backend Fundamentals

| Term | Meaning |
|---|---|
| **Client** | Browser (or later mobile app) that calls your APIs |
| **Server** | Our backend — the separate Express API (D036) — that enforces rules |
| **REST API** | HTTP endpoints using resources + verbs (GET/POST/PATCH/DELETE) |
| **Route Handler** | Next.js server function that handles one API path (we are **not** using these as the main API — Express is) |
| **Express** | Popular Node.js library for building HTTP APIs |
| **Separation of concerns** | Frontend (Next.js UI/SSR) and backend (Express API) as two apps |
| **CORS** | Browser rule: a page on origin A may need permission to call API on origin B |
| **SSR** | Server-Side Rendering — HTML built on the server for faster first paint / SEO |
| **Request / Response** | What the client sends / what the server returns |
| **JSON** | Usual data format for API bodies |
| **Status code** | 200 OK, 201 Created, 400 bad input, 401 not logged in, 403 forbidden, 404 missing, 409 conflict, 429 rate limit, 500 server error |
| **Authentication** | Proving who you are (login/session) |
| **Authorization** | What you’re allowed to do (only your books) |
| **Session** | Server-recognized logged-in state after login |
| **Cookie** | Browser-stored value often used to hold the session id |
| **ORM** | Object-Relational Mapper — typed code ↔ SQL (we use Prisma, D037) |
| **Migration** | Versioned change to database tables |
| **Primary key** | Unique id for a row (often UUID) |
| **Foreign key** | Column pointing at another table’s row |
| **Index** | DB structure that makes lookups fast (e.g. by userId) |
| **Transaction** | Group of DB writes that all succeed or all roll back |
| **Validation** | Check input before trusting it (types, size, enums) |
| **User isolation** | Queries always scoped to the logged-in user (no IDOR) |
| **IDOR** | Insecure Direct Object Reference — accessing someone else’s id by guessing URLs |
| **UUID** | Random unique id like `a3f2…` — not guessable in sequence |
| **Auto-increment id** | 1, 2, 3… — short, but easy to guess the next user’s rows |
| **Clerk** | Hosted auth product (UI + Google + passwords); free tier with limits |
| **Better Auth** | Open-source auth library; you store users/sessions in your own DB; $0 software |
| **Transactional email** | Automated mail for verify/reset (not marketing newsletters) |
| **Email verification** | Proving the user owns the inbox (click link in email) |
| **Console email / ethereal** | In dev, don’t send real mail — log the verify link in the terminal |
| **Soft verify gate** | Can use the app, but not a public page until email is verified (uploads are allowed, D117) |
| **From-domain vs link-host** | SMTP “from” often needs your domain; the verify **URL** can be localhost or a free `*.vercel.app` / tunnel host |

---

## Phase 5 — Reading Activity Architecture

| Term | Meaning |
|---|---|
| **Event** | A recorded fact: “user X highlighted … at time T” |
| **Event type** | Kind of fact (`highlight.created`, `progress.updated`, …) |
| **Payload** | JSON data inside the event (ids, positions, text snapshot, …) |
| **Current state** | Latest snapshot (e.g. one progress row: “now on page 85”) |
| **Event history** | Append-only list of what happened over time |
| **Idempotency** | Doing the same request twice doesn’t create duplicates / break state |
| **Idempotency key** | Client-generated unique id for one logical action |
| **Ordering** | Which event is “before” another (timestamps + tie-breakers) |
| **Activity** | Product word for reading-related events/actions |
| **Outbox (preview)** | Table of events waiting to be delivered to webhooks (Phase 8) |

---

## Phase 6 — Cross-device Synchronization

| Term | Meaning |
|---|---|
| **Device** | A browser/phone/laptop install registered to the user |
| **Sync** | Copying latest progress/annotations across devices |
| **Pull** | Device asks server “what changed since …?” |
| **Push** | Device sends local changes to server |
| **Conflict** | Two devices changed the same thing differently before syncing |
| **LWW** | Last-Write-Wins — newest server timestamp wins |
| **Field-level merge** | Different fields merge; same field may still conflict |
| **Eventual consistency** | Devices may differ briefly; they converge after sync |
| **Real-time** | Push updates to open devices quickly (WS/SSE) vs poll |
| **Polling** | Client asks every N seconds “anything new?” |
| **SSE** | Server-Sent Events — server pushes over HTTP one-way |
| **WebSocket** | Two-way persistent connection |
| **Cursor / since** | “Give me changes after this timestamp or event id” |
| **currentPosition** | Where to open the book now (LWW across devices) |
| **furthestPosition** | Farthest point reached (high-water); explicit Save sets it to the saved place (D108) |
| **Read vs Skim** | Read may raise furthest/%; Skim updates continue-here only (D102) |
| **Forward-only auto-save** | Debounced save won’t move current backward on accidental scroll |
| **Intentional go-back** | Save progress (or TOC jump) sets current to exact place, even earlier pages |
| **Tombstone** | Soft-delete marker so deletes can sync without resurrecting old rows |
| **Poll vs save debounce** | Poll = fetch others’ changes; debounce save = write your own progress |

---

## Phase 7 — Offline-first Architecture

| Term | Meaning |
|---|---|
| **Online-first (V1)** | App expects network for library/sync; limited offline behaviour |
| **Offline-first** | App usable without network; queues changes; syncs later |
| **Service Worker** | Background script that can intercept network and cache assets |
| **Cache API** | Browser store for HTTP responses (JS/CSS/pages, sometimes files) |
| **IndexedDB** | Browser database for structured data (progress queue, maybe book blobs) |
| **Outbound queue** | Local list of actions to push when back online |
| **PWA install** | “Add to Home Screen” — not the same as full offline reading |
| **Manual offline log** | V1 — paper/real-life reading log only (see OFFLINE.md) |
| **App offline (deferred)** | Cache books + queue mutations — not V1 |

---

## Phase 8 — Webhooks

| Term | Meaning |
|---|---|
| **Webhook** | Our server POSTs JSON to a URL the user owns when something happens |
| **Endpoint** | That URL (e.g. `https://my-notes.app/hooks/reading`) |
| **Subscription** | Which event types that endpoint wants (progress, highlights, …) |
| **Delivery** | One HTTP attempt to send one event to one endpoint |
| **Bearer token** | Secret string in `Authorization: Bearer …` so the receiver knows it’s us |
| **HMAC-SHA256** | Signature of the body with a shared secret — proves the body wasn’t faked |
| **Timestamp header** | Time of the send — reject very old requests (anti-replay) |
| **Replay attack** | Thief re-sends an old valid request later |
| **Idempotent consumer** | Receiver ignores duplicate event ids safely |
| **Retry** | Try again after failure |
| **Exponential backoff** | Wait 1s, then 2s, then 4s… between retries |
| **Outbox** | DB table of “events waiting to be delivered” — written in same transaction as the activity |
| **Delivery log** | History of attempts (success/fail, status codes) |
| **Secret rotation** | Replace the signing secret without breaking everyone at once |

---

## Phase 9 — Security

| Term | Meaning |
|---|---|
| **User isolation** | You only ever see your own books/data (query always filters by userId) |
| **IDOR** | Guessing another user’s UUID/URL to steal their data — we must block |
| **Rate limiting** | Cap how many requests per minute (stops abuse / credential stuffing) |
| **Input validation** | Reject bad/oversized/wrong-shaped data before trusting it |
| **SSRF** | Tricking our server into calling internal URLs (e.g. evil webhook to `http://127.0.0.1`) |
| **Secrets management** | API keys, HMAC secrets, DB URLs never in git; only in env |
| **Least privilege** | Storage/DB credentials can only do what they need |
| **Session security** | HTTP-only cookies, secure flags, CSRF care with cross-origin |
| **Takedown** | Process to remove reported illegal/infringing uploads |
| **Double-submit** | User clicks twice fast — UI disables; backend uses idempotency/limits |
| **In-flight request** | A request already running; UI shouldn’t start a second identical one |

---

## Phase 10 — Multi-platform Architecture

| Term | Meaning |
|---|---|
| **Shared backend** | One Express API + Postgres + storage all clients use |
| **Thin client** | App mostly UI; business rules live on the server |
| **Platform-specific reader** | PDF/EPUB engine may differ per OS (web PDF.js/epub.js; native later) |
| **React Native / Expo** | Build Android/iOS from JS/React family (future) |
| **Tauri** | Desktop shell with web frontend + Rust host — **not planned**; desktop = PWA/browser (D071) |
| **Contract / API-first** | Future mobile clients must work against the same REST rules as web |

---

## Phase 11 — Testing and Production

| Term | Meaning |
|---|---|
| **Unit test** | Test one small function in isolation |
| **Integration test** | Test API + DB (or modules) working together |
| **E2E test** | Test full user flow in a browser (upload → read) |
| **Test pyramid** | Many unit, fewer integration, few E2E |
| **CI** | Run tests automatically on each push (e.g. GitHub Actions) |
| **Staging** | Optional almost-prod environment before real users |
| **Observability** | Logs + errors so you can see what broke |
| **Structured logging** | Logs as JSON fields (requestId, userId) not random strings |
| **Health check** | `/health` endpoint for “is API up?” |

---

## Phase 12 — Design gaps (D080–D090)

| Term | Meaning |
|---|---|
| **First-party cookie** | Cookie belonging to the site shown in the address bar — always sent |
| **Third-party cookie** | Cookie belonging to a different site than the page — Safari blocks these by default |
| **Public suffix domain** | Shared hosting domain like `vercel.app`; each subdomain counts as a separate site for cookies |
| **Rewrite / reverse proxy** | Next.js forwards `/api/*` to Express, so the browser only ever talks to one site (D080) |
| **`X-Forwarded-For`** | Header a proxy adds with the real user IP — needed for rate limits behind the proxy |
| **Hashing** | One-way fingerprint — good for checking a secret, impossible to get the secret back |
| **Encryption** | Two-way lock with a key — needed when we must reuse the secret (webhook signing, D081) |
| **AES-256-GCM** | Standard encryption method; key kept in env |
| **Change counter / `syncVersion`** | Per-user “ticket number” stamped on every synced write; the sync cursor (D082) |
| **Range request** | Downloading only part of a file; PDF.js uses it, which breaks when the link expires (D085) |
| **Character offset** | Position counted in text characters from the start of an EPUB chapter (D084) |
| **SMTP** | Standard protocol for sending email |
| **App password** | Special password Gmail issues for SMTP apps when 2-step verification is on (D086) |
| **Nodemailer** | Node.js library that sends email over SMTP |
| **Pending upload** | Record of an upload that was started but not finalized yet; expires and gets cleaned up (D088) |
| **Cleanup job** | Background task that deletes expired/orphaned data |
| **DNS rebinding** | A domain changes its IP after we checked it — why SSRF checks run at send time (D090) |
| **Following redirects** | Automatically going to a new URL the server points to — disabled for webhooks to keep SSRF checks meaningful |

## Phase 12 — Product questions (D091–D097)

| Term | Meaning |
|---|---|
| **Cascade delete** | Deleting a parent row (User) automatically deletes the rows that belong to it (books, annotations, …) (D094) |
| **Re-authentication** | Authenticating again before a dangerous action; Readshelf uses a fresh Google flow before deletion (D103) |
| **Right to erasure** | A user's legal right to have their personal data deleted — India's DPDP Act gives one (D094) |
| **DPDP Act** | India's Digital Personal Data Protection Act — the privacy law that applies to our India-facing launch |
| **Opt-in** | Off until the user deliberately turns it on (showcase books, D095) |
| **Moderation record / audit log** | A saved row saying what admin action was taken, to whom, why, by whom, when (`ModerationAction`, D097) |
| **CLI script** | A program run from the terminal (`npm run admin:…`) instead of through a web page |
| **Monorepo** | One repository holding several apps (web + api) |
| **npm workspaces** | npm's built-in way to manage several packages in one monorepo (D096) |
| **LTS** | Long-Term Support — the Node.js version line that gets fixes for years; safest for hosting |
| **`.nvmrc` / `engines`** | Files/fields that pin which Node version the project expects |
| **Neon** | Free cloud PostgreSQL service — our dev database, no install needed (D099) |
| **Database branch (Neon)** | A separate copy of the database — `dev` for coding, `test` for tests so they never wipe dev data |
| **Connection string** | One URL holding the database address + username + password — a secret, lives only in `.env` |
| **`.env` / `.env.example`** | `.env` holds real secrets (gitignored); `.env.example` lists the variable names only, committed |
| **Docker** | Tool that runs programs in isolated containers — **not used** on the developer PC (D099); GitHub's CI machines may use it internally |
| **Vitest** | Fast TypeScript-friendly test runner for unit and integration tests |
| **Playwright** | Tool that drives a real browser for end-to-end tests |
| **ESLint / Prettier** | ESLint finds likely bugs and bad patterns; Prettier formats code the same way every time |

## Phase 12 — Public API keys (D098)

| Term | Meaning |
|---|---|
| **API key / personal access token** | Long random password for a program, made by a user for their own scripts |
| **OAuth app** | Third-party app that many users sign into and grant access ("Allow X to…") — not in V1 |
| **`Authorization: Bearer`** | HTTP header that carries the key with each request |
| **Key prefix** | Fixed start of every key (e.g. `br_`) so leaked keys are easy to spot |
| **Scope / level** | What a key is allowed to do — Read-only or Read & write |
| **Least privilege** | Give each credential only the access it needs |
| **Session-only route** | Endpoint that refuses API keys and needs a signed-in browser session (account, keys, webhooks, devices) |
| **Revoke** | Cancel a key so it stops working on the next request |
| **Key rotation** | Replacing a key with a new one — here: create new, swap, revoke old |
| **API versioning (`/v1`)** | Version in the URL so breaking changes can go to `/v2` without breaking scripts |
| **CORS** | Browser rule for which other websites may call an API — kept closed for key-based calls |

---

## Later phases (placeholders — fill when discussed)

