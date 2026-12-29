# Decisions

Record of product and architecture decisions. Agents must not silently reverse these. If a decision must change, discuss with the human first and update this file.

Format:

- **ID** — stable reference
- **Status** — approved | pending | rejected
- **Date** — when locked
- **Context** — why it came up
- **Options** — what we considered
- **Choice** — what we picked
- **Why** — reasoning
- **Implications** — what later phases must respect

---

## D001 — Product vision and V1 positioning

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:** Personal ebook library + strong PDF/EPUB reader + activity tracking + multi-device sync + public API + webhooks + catalog + showcase
- **Why:** Matches the stated goal of excellent reading UX, cross-device continuity, and external integrations
- **Implications:** Phases 2–8 are in scope for V1 product capability; native apps and deep offline-first are not

---

## D002 — Target users

- **Status:** approved
- **Date:** 2026-11-21
- **Options:** individuals only; students only; developers only; everyone with progressive disclosure
- **Choice:** Everyone, with progressive disclosure (Integrations/Developer settings for API/webhooks)
- **Why:** Product is meant for public use across reader types without cluttering the core reader UI

---

## D003 — Launch model

- **Status:** approved
- **Date:** 2026-11-21
- **Options:** private friends/family only; public signup
- **Choice:** Public signup
- **Why:** Intended as a real public project (e.g. LinkedIn), not a private toy
- **Implications:** ToS, takedown, quotas, and copyright-safe defaults are mandatory — not optional polish

---

## D004 — Platforms in V1

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:** Responsive web + basic PWA install; design backend for future mobile/desktop clients
- **Rejected:** Building React Native / Tauri in parallel for V1
- **Why:** Solo + learning; one strong web client first reduces risk
- **Later narrowed:** desktop = PWA/browser only, no native desktop app (D071); future native clients = Expo mobile (D070)

---

## D005 — Catalog, showcase, social

- **Status:** approved (amended 2026-12-06 — catalog coding deferred; showcase ships in M6)
- **Date:** 2026-11-21
- **Choice:**
  - Catalog: **in V1 product scope**, but **not built in Milestone 6** — personal library only until a later pass
  - Showcase: **in V1** (public profile) — built in M6
  - Social (follow users, book clubs): **out of V1**
- **Why:** Catalog helps first-run experience; showcase is useful marketing/learning; social adds moderation complexity too early. Human: catalog is lower priority than showcase
- **Later:** Showcase defaults (off; per-book opt-in) in D095; catalog ownership/seed when human asks

---

## D006 — Public highlights on showcase

- **Status:** approved (amended 2026-12-08 — no public highlights in V1 showcase)
- **Date:** 2026-11-21
- **Options considered:** notes-only; opt-in per highlight; soft character limit; public-domain full quotes only; full public quotes with user responsibility; no public highlights
- **Choice (V1 ship):** **No public highlights** — showcase shows opted-in books + covers + progress only. Highlights/notes stay private.
- **Earlier design (kept for later if needed):** H4+H2+H1 — opt-in per highlight; catalog books could show quote+note; personal uploads would show note+location only (never quote by default)
- **Why amended:** Without showing quote text, highlight opt-in felt pointless; human preferred books+progress only
- **Later:** Which books appear at all (per-book opt-in, profile off by default) — D095; public highlights may return with catalog
- **Rejected:** Unlimited full public quotes for personal uploads (highest abuse/legal risk)

---

## D007 — Manual offline reading log (real-life / paper)

- **Status:** approved (clarified Phase 7 — not a substitute for app-offline)
- **Date:** 2026-11-21
- **Choice:**
  - **Page / position: required**
  - Minutes read: optional
  - Date: optional (system can default to “now” when omitted — exact UX TBD in Phase 2/5)
  - Short note: optional
- **Purpose:** Log reading of a **physical/paper copy** (or reading done entirely outside this app’s reader) for a book that exists in the library
- **Not for:** “Wi‑Fi dropped while using our web reader” — that is **app offline** (D008 / D053), a different problem
- **Why:** Real-life reading tracking without pretending the app works offline
- **Related:** Deep app offline-first is deferred (D008)

---

## D008 — Offline-first browser sync (app offline)

- **Status:** approved (deferred)
- **Date:** 2026-11-21
- **Choice:** Out of V1 / later phase — cache books + queue mutations with no network
- **Why:** Service Worker + IndexedDB file cache + offline queues + reconnect conflicts is a large system
- **Implications:** V1 sync/reader expects network. PWA install can exist without full offline reading of large books. Manual offline log (D007) does **not** replace this

---

## D009 — Multi-device sync, API, webhooks in V1

- **Status:** approved (amended 2026-12-05 — personal API keys deferred; see D098)
- **Date:** 2026-11-21
- **Choice:** V1 includes multi-device sync with conflict handling and the **webhook** platform. A public **personal API key** surface is designed (D098) but **not shipped in V1** — add later if script access is needed
- **Why:** Core differentiators; not optional extras for this product. Keys aren’t required for normal in-app reading
- **Implications:** Event model, idempotency, and conflict rules must be designed before coding those areas (Phases 5–8)

---

## D010 — Total pages / location total

- **Status:** approved (amended 2026-11-24 — see D034)
- **Date:** 2026-11-21
- **Choice:** Every completable book must have a known total (`totalPages` or EPUB-equivalent) from **file extraction**, never from free user typing
- **Details:**
  - Uploaded PDF/EPUB: **extract** totals from the file
  - User must **not** set/override `totalPages` (anti-cheat / anti-gamification abuse)
  - Manual offline log uses the book’s stored extracted total
  - If extraction fails → see D034 (do not trust user-entered page counts)
- **Why:** Progress tracking needs a real denominator; user-typed totals enable fake “finished” books
- **Note:** Exact EPUB location model details remain P009 / implement-time

---

## D011 — Copyright / file safety product rules

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:** Private-by-default storage posture listed in PROJECT_OVERVIEW.md (no public file links, no file sharing, no cross-user dedupe, no upload discovery, ToS, takedown, repeat-infringer disable, quotas)
- **Why:** Public signup + user uploads requires not becoming a distribution/piracy host
- **Pending detail:** Exact India-facing legal copy and complaint flow text (Phase 9 / launch)
- **Note:** Not all PDFs are piracy; many legal DRM-free PDFs exist. Product still must not help redistribute files

---

## D012 — Budget and hosting posture

- **Status:** approved (direction)
- **Date:** 2026-11-21
- **Choice:** $0 budget; prefer free tiers; local Postgres/MinIO acceptable during development (dev now uses Neon + a cloud dev bucket instead — D099)
- **Candidate tools (not locked until relevant phase):** Vercel Hobby, Better Auth, Neon or Supabase Postgres, Backblaze B2 / Supabase Storage / Cloudflare R2, Upstash QStash or Inngest for webhook retries
- **Why:** Zero spend constraint; candidates fit free tiers if quotas/size limits are designed in
- **Implications:** Presigned uploads required (free serverless body size limits); per-user storage quotas required

---

## D013 — Build milestone order

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:**
  1. Auth + personal library + upload/delete
  2. Full PDF + EPUB readers (real reading UX, not a toy)
  3. Annotations + progress/sessions + manual offline log (+ total pages)
  4. Multi-device sync + conflict handling
  5. Public API + webhooks
  6. Catalog + showcase
  7. Basic PWA install shell
- **Why:** V1 must solve real use cases; coding still happens in small reviewable steps. Catalog/showcase after stable book + activity data
- **Note:** This is delivery order, not “MVP means weak reader”

---

## D014 — Documentation and agent handoff

- **Status:** approved
- **Date:** 2026-11-21
- **Options:** gitignore all docs; commit docs
- **Choice:** **Commit `docs/`** to the public repo
- **Why:** Primary use case is agent/session handoff and not losing decisions when context switches. Human accepted committing docs after initially preferring gitignore
- **Implications:** No secrets in docs. Agents must read docs before coding. Update DECISIONS + PROGRESS when things change

---

## D015 — Coding and learning methodology

- **Status:** approved (coding step size amended by D079 — milestone-sized slices allowed)
- **Date:** 2026-11-21
- **Choice:** Follow project RULES.md — discuss → teach concepts → alternatives → human approval → document → implement (step size per D079) → review. No assumption-driven coding. Human must be able to explain architecture to a senior developer
- **Why:** AI-assisted build with human owning product/architecture understanding

---

## D016 — Country / team / timeline

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:** India primary launch; solo developer; no hard deadline; quality and learning first
- **Implications:** Prefer clear ToS/takedown over US-only legal framing; international users may still appear via LinkedIn

---

## D017 — Progress model (library + readers)

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:**
  - Library list always shows **percent read**
  - **PDF:** store `currentPage` + `totalPages`; display pages and % (`85 / 320 · 27%`)
  - **EPUB:** store **spine position** (chapter href/index) + position within chapter; display **%** (and in-reader maybe `Chapter N · %`). Do not rely on fake EPUB page numbers for sync
- **Why:** EPUB page numbers change with font size; % + spine is honest across devices
- **Resolves:** P004 (product-level); exact CFI vs offset fields still fine-tuned at implementation in Phases 2/5

---

## D018 — Highlight storage

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:** **Position + text snapshot**
  - PDF: page + rects (geometry) + selected text
  - EPUB: CFI or chapter+offsets + selected text
- **Rejected:** text-only; geometry-only
- **Why:** Position for jump/draw; text for display/backup when layout shifts slightly

---

## D019 — Reader route / chrome

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:** One route `/read/[id]`; detect format; swap PDF.js vs epub.js engine; shared shell, format-specific controls
- **Rejected:** Fully separate apps with duplicated chrome; dual-pane always

---

## D020 — App theme vs book theme

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:**
  - **App theme** (light/dark) always applies to chrome/library
  - **EPUB:** real book themes (light / dark / sepia) + fonts/margins/spacing
  - **PDF:** optional invert/filter dark rendering only, with documented limitations (scans may look bad)
- **Why:** Be honest about PDF limits; EPUB can truly restyle

---

## D021 — Manual offline reading log UX

- **Status:** approved
- **Date:** 2026-11-21
- **Choice:** Entry from **library and reader** (same form)
  - PDF: **page required** (`1…totalPages`)
  - EPUB V1: **overall % required** (simple); chapter+% refinement allowed later if needed
  - minutes, date, short note: optional (date may default to now)
  - Saves a reading-activity record and updates current progress (overwrite rules refined in Phase 6 for multi-device)
- **Why:** Covers “read outside the app” without deep offline-first sync
- **Later:** A log behind current only moves current back when the user ticks a checkbox — D091

---

## D022 — Progress auto-save + Save button + status UI

- **Status:** approved (amended with D050 forward-only auto-save)
- **Date:** 2026-11-21
- **Choice:**
  - **Auto-save** is primary: track position in memory on every navigation; **debounce** (~2–5s) writes; **flush** on tab hide/leave (`visibilitychange` / `pagehide`); **dirty flag**; **upsert** progress per user+book
  - **Auto-save/flush** only moves **`currentPosition` forward** (D050); may always raise **`furthestPosition`**
  - **Save progress** button forces an immediate write of the **exact** on-screen position (including **backward**)
  - **Status indicator** (not a loud countdown): `Pending` (“Saving soon…”) → `Saving…` → `Saved` / `Error`
  - On **Error**: keep reading position; show couldn’t save + **Retry**; optional localStorage safety net until server ack
- **Rejected:** Save-button-only; chapter-change-only saves; literal 3…2…1 countdown as main UX; auto-saving accidental scroll-back as current
- **Engineering terms to know:** debounce, dirty flag, upsert, idempotent progress write, lifecycle flush, save-status state machine
- **Why:** Skimming must not spam bad saves or lose place; intentional go-back via Save; accidents don’t sync

---

## D023 — Highlight colors, notes, reader extras (defaults after “all good”)

- **Status:** approved (architect defaults; human said all good — change if wrong)
- **Date:** 2026-11-21
- **Choice:**
  - Highlight colors: **~4 presets** (not one-only)
  - Notes: **on highlights and free-standing** at a reading position
  - V1 reader extras: **TOC sidebar = yes**; **basic in-book search = yes**; **reading timer = no** (later)
- **Why:** Color presets help students; free-standing notes help researchers; TOC is essential for EPUB; search is high value; timer is non-core for V1

---

## D024 — Reader layout + assist ball + engines

- **Status:** approved
- **Date:** 2026-11-22
- **Choice:**
  - Layout **L3 Hybrid**: thin top bar always visible; TOC and annotations as **drawers**; center is the book engine
  - **Floating assist ball (FAB)** on the reader: one small touch target that opens controls/menu (TOC, annotations, format controls, Log reading, Save progress, search). Primary mobile discovery path — not “tap center only”
  - Engines: **PDF.js** for PDF, **epub.js** for EPUB (wrappers around them OK at implement time; engines stay these)
  - Responsibility split: engines render + emit location/selection events; our app owns chrome, persistence, debounce/status, auth’d file access
- **Rejected:** Fully immersive chrome-hide-only (L1); fixed heavy chrome always (L2); tap-center as the only way to reach controls
- **Why:** Clean reading surface with one obvious assist control; engines don’t invent product features

---

## D025 — Open behaviour, PDF text layer, scanned PDFs

- **Status:** approved
- **Date:** 2026-11-22
- **Choice:**
  - Opening a book **restores last saved progress** position
  - PDF **text layer on** so selection, highlights, and basic in-book search work when text exists
  - **Scanned / image-only PDFs**: still readable; page-level bookmarks and free-standing page notes allowed; **text highlights may be unavailable** when there is no text layer (no OCR in V1)
- **Why:** Resume where you left off; honest limits without blocking scan-heavy libraries

---

## D026 — Reading settings persistence (E1)

- **Status:** approved
- **Date:** 2026-11-24
- **Research (similar apps):**
  - **Kindle:** font/layout/theme preferences apply to **all books** (global); named custom themes exist, not per-title overrides
  - **Google Play Books:** font/display settings are **library-wide** (users often request per-book; not available)
  - **Apple Books:** reading themes/fonts are remembered **per book**
  - **KOReader** (common among sideload/self-hosted users): known for **per-book** (and richer) settings
- **Options:** A per-book only · B global only · C global default + per-book override
- **Choice:** **C — global default + per-book override**
  - New books start from the user’s global EPUB/PDF reader defaults
  - Changing settings while reading a book saves an override for **that book only**
  - Sync later carries both global prefs and per-book overrides (Phase 6)
- **Why:** Market is split (Kindle/Play = global, Apple/KOReader = per-book). C matches how power users think: “my usual size” plus “this dense textbook needs larger type / this PDF needs fit-width” without forcing every title to share one zoom
- **Rejected for V1:** Global-only (B) — too weak for mixed PDF+EPUB libraries; Per-book-only with no defaults (A) — annoying for every new book

---

## D027 — Annotation edit / delete (E2)

- **Status:** approved
- **Date:** 2026-11-24
- **Choice:** V1 supports **edit note text**, **change highlight color**, and **delete** highlights, bookmarks, and notes
- **Why:** Annotations are useless if they are create-only; matches Codexa and other serious readers
- **Later:** Bookmark labels editable too — D093

---

## D028 — Broken book open errors (E3)

- **Status:** approved
- **Date:** 2026-11-24
- **Choice:** On missing/corrupt/unreadable file: **clear error screen** + back to library; **never** infinite spinner. Show a **clear reason** when known (examples: file not found, unsupported encryption/DRM, corrupt EPUB/PDF, network failed to fetch file, no permission)
- **Why:** Debuggable UX; users and support need to know *why* open failed

---

## D029 — Storage backend shape (F1)

- **Status:** approved
- **Date:** 2026-11-24
- **Choice:** **S3-compatible object storage** from the start — **MinIO (or equivalent) locally**, Cloudflare R2 / Backblaze B2 / Supabase Storage in prod (exact vendor still P001)
- **Rejected:** Local disk-only prod path; storing file bytes in Postgres
- **Why:** Same upload code path in dev and prod; free-tier friendly; fits private objects
- **Later:** Local MinIO dropped — dev uses a cloud S3-compatible dev bucket (D099)

---

## D030 — Upload path (F2)

- **Status:** approved
- **Date:** 2026-11-24
- **Choice:** **Presigned direct-to-storage upload** (browser → storage). API only authorizes, presigns, and finalizes
- **Rejected:** Multipart/proxy upload through Next.js for whole file (free serverless body limits ~4.5MB)
- **Why:** Large PDFs work on $0 hosts; see FLOWS.md “Book upload”
- **Learn:** Proxy vs direct explained in Phase 3 chat + CONCEPTS.md

---

## D031 — Quotas (F3)

- **Status:** approved (starting numbers; **config-adjustable**)
- **Date:** 2026-11-24
- **Choice:**
  - Max file size: **50 MB**
  - Per-user storage: **250 MB** starting hard cap (~5 × 50 MB) — adjustable as users/budget change
  - No cross-user shared storage of the same bytes (D011)
- **Why:** Early user volume is small; 10 users × 250 MB ≈ 2.5 GB fits early free-tier planning; raise later via config when needed
- **Note:** Exact cloud vendor free limits re-checked at deploy (P001)

---

## D032 — Allowed types + delete policy (F4 / F5)

- **Status:** approved
- **Date:** 2026-11-24
- **Choice:**
  - V1 types: **PDF + EPUB only** (MOBI/CBZ later if ever)
  - **No “replace file on same book id” in V1**
  - Uploading the same PDF twice = **two separate library books** (no same-user content merge)
  - **Delete** = cascade annotations/progress + delete DB row + delete storage object
- **Why:** Replace (keep highlights while swapping file) is complex and easy to corrupt annotations when page counts change. Two rows is honest and simple
- **What “replace” meant:** updating the file behind an existing book entry — **not** in V1

---

## D033 — Metadata editability (F6 partial)

- **Status:** approved
- **Date:** 2026-11-24
- **Choice:** After upload, **extract** title/author/cover when the format provides them (EPUB OPF strong; PDF info dict when present). **User may edit** title/author (and similar display metadata). Cover: use extracted when available
- **Why:** EPUB metadata is reliable enough to help; users still fix bad titles

---

## D034 — Totals only from extraction (F6 / anti-abuse)

- **Status:** approved
- **Date:** 2026-11-24
- **Choice:**
  - `totalPages` / EPUB location total come **only from the file** (PDF page count from parser; EPUB from server character counts per spine item — D084)
  - **Users cannot enter or override totals**
  - If PDF page count (or required EPUB total) **cannot be extracted** → finalize fails with a **clear reason**; book is not added as a normal completable library item
- **Why:** User-typed totals break trust for % complete and any future gamification (“set total=1, read 1 page, mark finished”)
- **Amends:** D010

---

## D035 — Password-encrypted / DRM-locked files (P010)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Block** password-protected PDFs and encrypted/DRM-locked EPUBs in V1 at upload finalize
- **UX:** Clear error (e.g. “This file is password-protected or locked. Remove the protection and upload again.”) — aligns with D028
- **Rejected for V1:** Password prompt + decrypt flow; storing user file passwords
- **Why:** Keeps extraction (D034), privacy, and $0 scope simple; encrypted handling is a later enhancement if ever needed

---

## D036 — Frontend / backend separation (B1 revised)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:**
  - **Frontend:** Next.js (App Router) for UI + **SSR/SSG** where useful
  - **Backend:** separate **Node.js + Express** REST API
  - Frontend calls Express over HTTPS/JSON (dev: two local ports; prod: two services or one reverse-proxied domain)
- **Rejected for V1:** Next.js Route Handlers as the only API (original proposal) — human wants clearer separation and is more comfortable with Express
- **Implications:**
  - CORS and cookie/token auth must be designed deliberately (same-site vs cross-origin)
  - SSR in Next.js still works: server components/pages can fetch from Express (with care for auth headers/cookies)
  - Prisma + business rules live in the **Express** app (single source of API truth for web + future mobile + public API)
  - Webhook workers later can sit beside Express more naturally
- **Why:** Learning clarity + one API for all clients; Next keeps rendering strengths

---

## D037 — API style, DB, IDs, errors (B2/B3/B4/B7)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:**
  - **REST/JSON** on Express
  - **PostgreSQL + Prisma**
  - **UUID** primary keys for public resources (books, annotations, etc.)
  - Error body: **`{ "error": { "code": "...", "message": "..." } }`** consistently
- **Why:** Fits public API story; UUID avoids guessable `/books/1`; consistent errors help UI and integrators

---

## D038 — Annotation entities (B6)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Highlight** and **Note** (notes free-standing or linked to a highlight) + separate **Bookmark**; plus **User**, **Book**, **ReadingProgress** as core entities
- **Why:** Matches product behaviour (D023); exact columns in DATABASE.md when we document schema

---

## D039 — Auth provider (B5)

> Current sign-in rules: **D106** and **D117** (Google, or email and password). Details below are historical.

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Better Auth** on the Express + Postgres stack (users/sessions in our DB)
- **V1 auth features to support:** email/password; session cookies for web; forgot-password / verification **when email sending is configured**
- **OAuth (Google):** optional follow-on after password auth works — not required to start coding auth
- **Rejected for V1:** Clerk as primary (vendor MAU path); Auth.js as primary with split Express API
- **Why:** $0 software, ownership, learning, fits Express+Prisma; public API later can use sessions/API keys we control
- **Note:** Transactional email provider still needed for verify/reset mails — see D040 direction / P013 free-tier email

---

## D040 — Auth email sending (direction)

> Current sign-in rules: **D106** and **D117** (Google, or email and password). Details below are historical.

- **Status:** approved (direction; exact vendor P013) — **production sending amended by D086** (dedicated Gmail SMTP; links never shown in prod UI)
- **Date:** 2026-11-25
- **Choice:**
  - **Now (no paid domain):** do **not** depend on Resend-style “custom domain required” sending. Use **dev/console (or Maildev/Ethereal) link paste** — Better Auth still creates verify/reset tokens; we **show/log the URL** so the user (or you in testing) can open it.
  - **Later (when domain is affordable):** add a real transactional sender (Resend/Brevo/etc.) with SPF/DKIM on that domain.
  - Verify/reset **links** can point at free hostnames (`localhost`, `*.vercel.app`, Render/Fly URL, Cloudflare Tunnel URL) — buying a domain is **not** required for the link target.
- **Why:** Human has $0 for a domain now; product must still be buildable and testable
- **Rejected as a blocker:** “Must have Resend + custom domain before auth works”

---

## D041 — Email verification policy (P011)

> Current sign-in rules: **D106** and **D117** (Google, or email and password). Details below are historical.

- **Status:** approved
- **Date:** 2026-11-25
- **Amended by D117:** uploads no longer need a verified email.
- **Choice:** **Soft** — account works after signup; **uploads are blocked** until email is verified. Clear UX message to verify first. Browse/login/read (e.g. catalog) can work without verification as we define at implement time; **personal upload** requires verified email.
- **Why:** Protects storage quotas from throwaway signups without locking the whole app

---

## D042 — Next ↔ Express auth transport (P012 direction)

- **Status:** approved (direction; exact cookie names at implement) — **transport amended by D080** (browser calls Express through the Next.js `/api` proxy; no cross-site cookies)
- **Date:** 2026-11-25
- **Choice:**
  - Prefer **same-site deployment shape** when possible: e.g. `app.example.com` + `api.example.com` with shared parent cookie domain **once** a domain exists; until then local `localhost:3000` (Next) + `localhost:4000` (Express) with CORS + `credentials: true` and Better Auth cookie settings for local dev
  - Browser calls Express with **session cookies** (HTTP-only); not long-lived tokens in `localStorage` for the web app
  - Public developer API later uses **API keys / bearer** (separate from browser cookies) — Phase 8/API docs (designed in D098)
- **Why:** Matches Better Auth web sessions; avoids storing session secrets in JS-accessible storage

---

## D043 — Activity storage model (A1)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **State + activity events** — keep current-state tables (progress, highlights, …) and append activity events for important actions
- **Rejected:** State-only (weak webhooks/history); event-only replay as sole source (too heavy for V1)
- **Why:** Fast “where am I?” reads + fuel for sync/webhooks/history

---

## D044 — What emits events in V1 (A2)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** Events for **annotation CRUD**, **manual offline log**, and **meaningful progress saves** (Save button, tab flush, offline log). Debounced page flips still update **progress state** (D022) but do **not** spam one event per page
- **Rejected:** Event per page tick; annotations-only events
- **Why:** Useful integrations without drowning storage/webhooks

---

## D045 — Idempotency keys (A3)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Required** on mutating client APIs (create/update/delete and meaningful progress writes). Client sends an idempotency key; retries reuse the key; server returns original result without duplicating
- **Rejected:** Online without keys; server-only ids as sole dedupe
- **Why:** Flaky networks and future sync must not create double highlights/notes

---

## D046 — Event id + time (A4)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** Each activity event has a **UUID** `id` and **server** `createdAt`. Optional `clientCreatedAt` as metadata only — **not** the ordering authority
- **Rejected:** Client clock as source of truth; vector clocks in V1
- **Why:** One referee clock; stable ids for webhooks/sync acks

---

## D047 — Reading sessions (A5)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Simple sessions** — start on opening reader; end on leave/hide; also auto-end after idle (timeout tuned at implement). Store duration for basic “minutes read”
- **Rejected for V1:** Full analytics suite (WPM, heatmaps, leaderboards, rich dashboards)
- **Why:** Enough for time-read without building a second product; full analytics deferred to a later wishlist
- **Rejected reason (full analytics):** multiplies schema/UI/testing; delays core library/reader/sync/API; weak until reading loop is trusted; easy to add later on top of simple sessions + events

---

## D048 — Device registration (S1)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Explicit device registration** — on login/use, create a device row (id, label, last seen); user can list devices; revoke later
- **Rejected:** No device list; silent fingerprinting
- **Why:** Debuggable sync + stolen-device revoke path

---

## D049 — What syncs (S2)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** Sync **progress, highlights, bookmarks, notes, reading settings** (global + per-book overrides). Book **files** stay in object storage (each device fetches via authorized URL) — not via the sync event pipe
- **Why:** “Everything reading-related” without reinventing file sync

---

## D050 — Progress conflicts = Netflix current + high-water furthest (S3)

- **Status:** approved (amended 2026-11-25 — accidental scroll guard; amended 2026-12-17 by D108 — explicit Save moves furthest)
- **Date:** 2026-11-25
- **Choice:** Store **two** progress concepts per user+book:
  1. **`currentPosition`** — where the reader opens next. Across devices: **LWW** on the progress write the server accepts.
  2. **`furthestPosition`** (library % / completion) — **high-water** (max) for auto-save, sync and logs; never decreases on an old device's lower report. An **explicit Save** sets it to the saved place instead (D108).
- **How `currentPosition` is written (anti fat-finger):**
  - **Auto-save (debounce/flush):** may update `currentPosition` only when the new position is **forward** (ahead of last saved current). May raise `furthestPosition` when appropriate (**Read** intent — see D102).
  - **Intentional go-back:** **Save progress** button, and intentional navigation (e.g. TOC jump), may set `currentPosition` to the **exact** place — including **backward**. An explicit Save also sets `furthestPosition` to that saved place (D108); auto-save never lowers it.
- **Annotations (highlight/bookmark/note):** **LWW per record**; deletes use `deletedAt` / tombstone so a newer delete wins over older edit
- **Rejected for V1:** Full CRDTs; manual conflict UI; progress high-water-only with no go-back path; pure Netflix auto-save on every scroll-back; progress LWW-only with no furthest
- **Why:** Intentional re-read works; accidental scroll-back does not silently become continue-here; % complete stays honest (Skim vs Read in D102; explicit Save declares the place in D108)

---

## D051 — Sync transport (S4)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Polling first** (`GET /sync?since=cursor` every N seconds while app open / reader open). Optional **SSE later** for faster push. WebSockets not required for V1
- **Important:** Sync polling is **not** the same as progress save debounce UI (Pending→Saved). Save = write *your* position; poll = fetch *other devices’* changes
- **Why:** Correctness and $0 simplicity first; SSE is an optimization later (P002)
- **Later:** What the open reader does when a poll brings another device's position — D092

---

## D052 — Sync API shape (S5)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Normal REST writes** (with idempotency) + **`GET /sync?since=cursor`** pull. No giant sync blob. Cursor defined in D082 (per-user change counter)
- **Why:** Evolves cleanly; same APIs for UI and public API story

---

## D053 — V1 offline boundary (O1)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** V1 is **online-first** for library, reader, and sync. Deep app-offline (book cache + mutation queue) is **later** (D008)
- **Also in V1:** manual **paper/real-life** offline log (D007); basic PWA install without offline book cache (D054)
- **Why:** Keeps scope honest; two offline types stay separate

---

## D054 — PWA in V1 (O2)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Installable PWA shell** (add to home screen). **No** offline cache of PDF/EPUB book files in V1
- **Why:** Install UX without pretending books work on a plane

---

## D055 — Later offline-first blueprint (O3)

- **Status:** approved (design intent only — not V1 build)
- **Date:** 2026-11-25
- **Choice:** When built later: Service Worker + app-shell cache; IndexedDB for outbound queue (+ optional book blobs); push with idempotency keys (D045); reuse D050 conflict rules; clear offline/pending-sync UI
- **Why:** Document direction so Phase 7 isn’t reinvented from scratch later

---

## D056 — Network-down UX in V1 (O4) + two offline types

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:**
  - When the **app** has no network: show a **clear banner** — reading/sync/upload unavailable; try again when online. **Do not** tell users to use **Log reading** as the fix for Wi‑Fi down.
  - **Log reading** copy/UX must describe **paper / real-life reading outside the app**, not app-offline mode.
- **Two types (must not confuse in product or docs):**
  1. **App offline** — our PWA/web app without network (deferred engine)
  2. **Real-life offline** — paper book or reading outside our reader (manual log in V1)
- **Rejected:** Using manual offline log as the primary workaround messaging for lost Wi‑Fi
- **Why:** Human clarification — log reading is for paper copies / outside reading, not “app went offline”

---

## D057 — Webhook delivery timing (W1)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Outbox + async delivery** — save activity in DB first; insert outbox row in same transaction; background worker POSTs later
- **Rejected:** Inline HTTP inside the user request (slow/fragile); webhooks-only-manual-test
- **Why:** User save must not depend on their Notion/helper being up

---

## D058 — Webhook security (W2)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **HTTPS endpoints only** + **HMAC-SHA256** body signature + **timestamp** (reject stale) + **Bearer token** (shared secret in `Authorization`)
- **Rejected:** No secrets; bearer-only with no signature
- **Why:** Prove identity + body integrity + limit replay; matches product requirements

---

## D059 — Webhook event subscriptions (W3)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** Users subscribe per endpoint to types from **EVENTS.md** (progress meaningful updates, highlight/bookmark/note CRUD, offline_log, session start/end)
- **Rejected:** Fire every internal page tick; highlights-only platform
- **Why:** Useful integrations without spam

---

## D060 — Retries + delivery log (W4)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Exponential backoff**, capped max attempts, **delivery history** (status, response code, error). Failed-after-max goes to dead/failed state visible in UI
- **Rejected:** Retry forever; no retries
- **Why:** Reliable enough without hammering broken URLs

---

## D061 — Secret rotation (W5)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** Support **dual secrets** during rotation (old + new both valid briefly), then drop old
- **Rejected:** Instant-only replace with no overlap; skip planning rotation
- **Why:** Users can rotate without downtime

---

## D062 — Webhook worker tooling (W6)

- **Status:** approved (pattern locked; vendor later)
- **Date:** 2026-11-25
- **Choice:** **Postgres outbox** is required. Worker may be Express poller/cron and/or free-tier queue (QStash/Inngest/etc.) — **exact vendor = P016** at implement/deploy
- **Rejected:** Must have Redis+Bull on day one
- **Why:** $0-friendly; pattern matters more than brand name now

---

## D063 — Security baseline confirmed (Sec1)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Keep** all prior security-related decisions: private files + signed URLs, no file sharing/discovery/dedupe, soft email verify before upload, Better Auth HTTP-only cookies, UUID ids, user isolation on every query, webhook HTTPS+HMAC+bearer+timestamp, quotas, ToS/takedown intent
- **Why:** Phase 9 consolidates; no rollback

---

## D064 — Rate limiting (Sec2)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Basic V1 rate limits** on login/auth, upload/presign, mutating APIs, webhook test sends, and public API (when built). Exact numbers at implement
- **Rejected:** No limits until attacked; paid WAF-only approach
- **Why:** Public signup needs a first line of abuse control

---

## D065 — Double-submit / in-flight protection (UI + backend)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:**
  - **UI:** After one click on sensitive actions (upload, save, log reading, create webhook, etc.), **disable the button** (or show loading) until the request finishes — prevents double taps
  - **Backend:** While a duplicate in-flight request is meaningless, rely on **idempotency keys** (D045) where applicable; also reject/limit stampedes with rate limits (D064). Do not assume UI-only protection
- **Why:** Human asked for both layers — UI disable + server-side stop/ignore duplicate process
- **Note:** UI disable is UX; backend is the real safety net

---

## D066 — Webhook hardenings (Sec3)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** Lock now:
  - HTTPS only (already)
  - **SSRF guard:** block localhost / private / link-local webhook targets
  - **Delivery timeout** per attempt (e.g. 5–10s — exact P017-adjacent)
  - **Max webhook endpoints per user** (exact number at implement, small for free tier)
  - **Send test event** button in Integrations
- **Why:** Prevents common webhook abuse; improves debuggability

---

## D067 — Public API keys depth (Sec4)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Defer detailed API key design to Phase 12 / API docs** (option C). Direction from D042 stands: public/script access will use **API keys/bearer**, not browser session cookies — but scopes, rotation UI, and key format freeze later
- **Why:** Avoid designing the full developer API surface before Phase 10–12 consolidation
- **Rejected for now:** Fully specifying key system in Phase 9; using session cookies as the public API auth
- **Later:** Designed in Phase 12 as **D098** (resolves P019)

---

## D068 — Copyright / abuse process (Sec5)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Document the required process** in SECURITY.md now: report contact, takedown steps, repeat-infringer disable, upload acknowledgement. **Exact legal ToS/privacy text** remains P007 before large public launch
- **Rejected:** Skip all process until launch week
- **Why:** Public signup + uploads need an operable path even before lawyer-polished copy
- **Later:** How it's operated (owner scripts + `ModerationAction` records) — D097

---

## D069 — V1 platforms (M1)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Web + installable PWA only** in V1 (reaffirms D004 / D054)
- **Rejected:** Parallel Expo or Tauri during V1
- **Why:** Solo focus on one strong client

---

## D070 — Future mobile (M2)

- **Status:** approved (direction)
- **Date:** 2026-11-25
- **Choice:** **React Native + Expo** after web V1 is solid
- **Rejected for now:** Flutter; fully separate Swift/Kotlin as the first mobile path
- **Why:** Same JS/TS skills; consumes the shared Express API

---

## D071 — Desktop strategy (M3)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Desktop = PWA / browser only** — no separate Tauri/Electron app in the plan
- **Rejected:** Tauri later; Electron later (as committed direction)
- **Why:** Human preference; PWA install covers “app on computer” without a second desktop codebase. Can revisit only if PWA limits become a real product blocker

---

## D072 — Shared logic placement (M4)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Business rules on Express** (quotas, conflicts, webhooks, authz). Clients stay thin UIs + reader engines
- **Rejected:** Duplicating domain rules in each app; building a large shared domain npm package before a second client exists
- **Why:** One source of truth for all future clients

---

## D073 — Reader engines across platforms (M5)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** V1 web uses **PDF.js + epub.js**. Native mobile engines chosen **when** Expo is built; must speak the **same progress/annotation API contracts**
- **Rejected:** Forcing one engine everywhere today; server-rendered page images as the reader
- **Why:** Don’t block web V1; keep API stable for any engine

---

## D074 — Testing strategy (T1 + T2)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Test pyramid**
  - **Unit:** pure logic (progress forward-only, HMAC helper, validators)
  - **Integration:** critical Express + Prisma routes (auth gate, upload finalize, progress, idempotency, sync cursor, outbox insert)
  - **E2E:** few smoke flows only (e.g. signup/login → upload → open reader)
- **Rejected:** E2E-only; almost-no automated tests
- **Why:** Best balance for a solo learner building sync/webhooks — architect choice for T1
- **Later:** Runners = Vitest (unit + integration) + Playwright (E2E) — D096

---

## D075 — CI + local testing (T3)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Both** — **GitHub Actions** runs tests on push/PR **and** developer runs tests locally before pushing
- **Why:** Human asked A+B; CI catches forgotten runs, local is faster feedback

---

## D076 — Deploy shape (T4)

- **Status:** approved (direction; vendors P001)
- **Date:** 2026-11-25
- **Choice:** **Split $0-friendly deploy** — Next.js (e.g. Vercel) + Express (e.g. Render/Fly free) + Postgres (Neon/Supabase) + S3-compatible storage (B2/R2/Supabase)
- **Rejected:** Localhost-only forever as the prod plan
- **Why:** Matches Next/Express separation on free tiers

---

## D077 — Logging (T5) — keep simple

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **Simple structured logs** to stdout (`console`/lightweight logger) with request id where useful. **No** extra error-tracking SaaS (Sentry etc.) in V1
- **Rejected:** Adding more third-party observability tools for V1; full Datadog-style stack
- **Why:** Human asked to keep tooling simple; free host log viewers are enough early
- **Later:** Optional free error tracker if logs become painful (not required now)

---

## D078 — Staging (T6)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:** **No dedicated staging env** early — use **local + platform preview deploys** (e.g. Vercel previews) before promoting
- **Rejected:** Always-on full staging; prod-only with no checks
- **Why:** Best $0 fit (architect choice for T6)

---

## D079 — Coding pace + UI kits (instruction update)

- **Status:** approved
- **Date:** 2026-11-25
- **Choice:**
  - Coding pace: **milestone-sized / fuller generation allowed**; human learns by **reading code** and asking questions (no longer require 2–3 functions per step)
  - UI: **shadcn/ui** + Tailwind for app chrome; **Aceternity UI** for selective marketing/showcase polish
  - Skills checklist maintained in **SKILLS.md** (UI, backend, security, DevOps)
- **Rejected:** Function-by-function-only coding rule as mandatory; using Aceternity everywhere including reader chrome
- **Why:** Human requested faster code delivery + slow personal study; clear UI skill targets for agents

---

## D080 — Browser reaches Express through a Next.js `/api` proxy (amends D042)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Without a domain, free hosts put the web app and API on different public-suffix domains (e.g. `*.vercel.app` + `*.onrender.com`). The API's session cookie then becomes a third-party cookie, which Safari blocks by default — login would silently fail
- **Options:** A Next.js rewrite proxy · B buy a domain (`app.` + `api.` subdomains) · C tokens stored in JavaScript (already rejected in D042)
- **Choice:** **A** — the browser only calls `/api/*` on the web app's own origin; Next.js `rewrites` forward those calls to Express (dev: `localhost:3000/api` → `localhost:4000`; prod: web host → Express host). Next.js server code (SSR) calls Express directly and forwards the user's cookie header
- **Implications:**
  - Session cookie is first-party; browser calls need no CORS setup
  - Express trusts the proxy and reads the client IP from `X-Forwarded-For` (needed for rate limits, D064)
  - Better Auth base URL / trusted origin = the web app origin
  - Same-origin also keeps page-unload saves simple (D022 flush, session end)
  - Keep this shape after a domain is bought unless a real reason appears
- **Rejected:** Cross-site cookies between free-host domains; requiring a paid domain before login works
- **Why:** $0, simpler, works in all major browsers

---

## D081 — Webhook secrets encrypted at rest, not hashed

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** A hash is one-way, but signing each delivery (HMAC) and sending the bearer token need the original secret
- **Choice:**
  - Webhook secrets (current + secondary during rotation, D061) stored **encrypted** with AES-256-GCM; encryption key lives in env only
  - Secret shown to the user once, at creation/rotation
  - Credentials we only **verify** (public API keys, D098) are stored **hashed**
- **Implications:** Losing the encryption key means every endpoint must rotate its secret
- **Rejected:** Hashing webhook secrets (cannot sign with a hash)

---

## D082 — Sync cursor = per-user change counter (refines D051/D052)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** `GET /sync?since=cursor` needed a defined cursor. Events can't be it (auto-saves and settings changes emit no events, D044). Timestamps can miss rows (same-millisecond writes, slow transactions committing late)
- **Options:** A per-user change counter · B `updatedAt` + id tie-break · C separate change-log table
- **Choice:** **A**
  - Each user has one change counter
  - Every write to a synced row (progress, highlight, bookmark, note, reading settings) increments the counter in the same transaction and stamps the row's `syncVersion`
  - `GET /sync?since=N` returns synced rows (including tombstones) with `syncVersion > N`, plus the new cursor
- **Why:** Incrementing locks the user's counter row until commit, so one user's writes get numbers in commit order — no missed or duplicated changes
- **Implications:** Synced tables get `syncVersion` + index `(userId, syncVersion)`; deletes stay soft (D050) so they sync

---

## D083 — Stale devices: forward-only guard, server-time LWW (clarifies D046/D050)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** SYNC.md's example said a stale device "with older time" loses LWW — contradicting D046 (server time decides; client time is metadata only)
- **Choice:**
  - Keep LWW by the order the server accepts writes
  - Protection against stale devices is the **forward-only auto-save** rule (D050): a stale auto-save behind the saved `currentPosition` is rejected
  - An intentional **Save progress** / TOC jump from any device is accepted and wins, even when it moves current backward
  - `furthestPosition` stays max-only
- **Rejected for V1:** Base-version preconditions (`If-Match` + 409 conflict flow) — extra complexity for a personal reader

---

## D084 — EPUB position and total from server character counts (refines D017/D034)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** D034 requires a server-extracted EPUB total, but epub.js "locations" are computed in the browser and depend on settings
- **Options:** A server counts characters per spine item · B browser computes epub.js locations and sends the total · C chapter count only
- **Choice:** **A**
  - At finalize, the server unzips the EPUB, walks the spine in order, and stores each spine item's text character count + the total
  - EPUB position = `{ spineIndex, charOffset, cfi }` — `spineIndex + charOffset` is the comparable value (forward-only check, furthest max, %); `cfi` is for exact restore in epub.js
  - Paper log EPUB % (D021) is converted to `spineIndex + charOffset` on the server
  - If the spine/text can't be read, finalize fails with a clear reason (D034)
- **Implications:** Browser and server must count characters with the same text rule — exact rule fixed at implement (recorded with P009)
- **Rejected:** B — server can't verify it (breaks D034); C — % jumps unevenly between chapters of different length
- **Why:** Honest %, identical on every device and font size, verifiable by the server

---

## D085 — PDF loading in V1 = download the whole file once

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** PDF.js normally loads a PDF in pieces (range requests) during reading; short-lived presigned GET URLs expire mid-read
- **Options:** A download whole file, then render · B range loading + longer URL + reopen on expiry · C stream through Express
- **Choice:** **A** — fetch the whole file from the presigned GET URL with a progress bar, then open it in PDF.js from memory. The URL only needs to live long enough for the download
- **Accepted cost:** Big PDFs (≤ 50 MB) fully download before page 1 shows, and again on every open (no offline cache in V1, D054)
- **Later:** Revisit B if large PDFs feel slow
- **Rejected:** C — uses free-host bandwidth and wakes a sleeping server
- **Note:** epub.js loads the whole EPUB anyway

---

## D086 — Email before a domain = dedicated project Gmail over SMTP (amends D040)

> Current sign-in rules: **D106** and **D117** (Google, or email and password). Details below are historical.

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Showing verify links in the app makes verification meaningless (anyone can verify any address). Password reset can't safely work without real email
- **Options:** A dedicated project Gmail + SMTP app password · B Brevo/other sender with a Gmail single-sender (spam risk) · C no production email (reset disabled, verification dev-only)
- **Choice:** **A**
  - **Local dev:** console-printed links are fine (D040 behaviour)
  - **Production:** real verify + reset emails from a **dedicated project Gmail** account (2-step verification on, SMTP app password in env) via **Nodemailer**
  - Verify/reset links are **never shown in the production UI**
  - After a domain is bought: move to Resend/Brevo with SPF/DKIM (P013)
- **Limits:** Gmail's daily sending cap (a few hundred per day) — fine early; watch it as users grow
- **Implications:** D041's soft verify gate is meaningful in production. The human creates the Gmail account and app password; agents never handle that password. New dependency: Nodemailer
- **Rejected:** B — deliverability; C — no password reset for real users

---

## D087 — Idempotency stored in a dedicated table (refines D045)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Many mutations emit no event (debounced progress, book rename/delete, webhook create), so event rows can't hold every key
- **Choice:**
  - Required `IdempotencyRecord`: `userId`, `key`, request fingerprint (method + path + body hash), saved response (status + body), `createdAt`
  - Unique `(userId, key)`
  - Same key + same request → return saved response; same key + different request → error (e.g. `IDEMPOTENCY_KEY_REUSED`)
  - Rows deleted after a few days (exact TTL at implement)
- **Note:** ActivityEvent may keep the key for reference; it is not the dedupe mechanism

---

## D088 — Pending uploads + cleanup (refines D030/D031)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Never-finalized uploads leave orphan objects; a presigned PUT could carry an oversized file; parallel upload requests could overrun the quota
- **Choice:**
  - `upload-request` creates a `PendingUpload` (`userId`, `storageKey`, `format`, `declaredSize`, `expiresAt` ≈ 15 min)
  - Quota check counts finalized books **plus** unexpired pending uploads
  - Presigned PUT is short-lived; sign the exact size where the storage supports it
  - Finalize checks object size ≤ declared and ≤ 50 MB — otherwise deletes the object and returns a clear error; on success converts pending → Book in one transaction
  - A cleanup job deletes expired pending uploads and their objects (and retries failed object deletes from the delete flow)

---

## D089 — Webhook worker runs inside Express; sleep delays accepted (refines D062)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Free hosts (e.g. Render) sleep after idle time; an in-process worker sleeps with them
- **Options:** A in-process worker + accept delays · B queue service calls us (QStash/Inngest) · C always-on host (usually not free)
- **Choice:** **A** for the V1 build
  - Outbox guarantees nothing is lost; the worker drains the outbox when the server wakes
  - Optional free external scheduler may ping `/health` to wake the server
  - The same background loop may also run pending-upload cleanup (D088)
  - Final deploy vendor stays **P016**
- **Implications:** Docs/Integrations UI say deliveries can be delayed while the server sleeps

---

## D090 — Security protections ship with the milestone that creates the risk (refines D064–D066)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** IMPLEMENTATION.md had put rate limits, SSRF guard, and double-submit UI in a final hardening step
- **Choice:**
  - Step 1a (auth): login/signup rate limits
  - Step 1b (upload): presign/upload rate limits; button disable (D065)
  - Step 3 (annotations/progress): mutation rate limits; double-submit UI
  - Step 5a (webhooks): SSRF guard, per-attempt timeout, max endpoints, test-send limit
  - Step 5b (public API): API rate limits
  - Final pass: legal pages outline + overall security review only
  - **SSRF detail:** check the endpoint's resolved IP at **send time** (DNS can change after the URL is saved); **do not follow redirects**
- **Rejected:** All hardening at the end — features would ship unprotected for a while

---

## D091 — Paper log behind current position: optional "move back" checkbox (refines D021/D050)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** The app has the user at page 90 and they log page 45 from paper. They may have re-read on paper, or be logging an old session late (the date field allows past dates). D021 said a log "updates current progress" without saying what happens when the logged place is behind
- **Options:** A never move current back (forward-only, like auto-save) · B always move back (like Save progress) · C ask only when the logged place is behind
- **Choice:** **C**
  - When the logged position is **behind** `currentPosition`, the form shows a checkbox: "Also move my reading position back to page 45" (EPUB: to that %) — **unticked by default**
  - Unticked → the log entry, minutes, note, and `offline_log.created` event are saved; `currentPosition` stays where it is
  - Ticked → `currentPosition` is set to the logged place (an intentional move, like Save progress — D050/D083)
  - Logged position **ahead** of current → current moves forward as usual (no checkbox)
  - `furthestPosition` stays max-only in every case
- **Implications:** `POST /books/:id/offline-log` carries a flag (e.g. `moveCurrentBack`, default false); EPUB % is still converted on the server (D084)
- **Rejected:** A — a real re-read on paper could never move the place back; B — logging an old session late would silently rewind the reader
- **Why:** Both real cases work, and nothing moves backward by accident

---

## D092 — Newer position from another device while the reader is open: banner, no auto-jump (refines D051/D083)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Laptop has the book open at page 50; the phone reads to 90; the laptop's next sync poll learns `currentPosition` = 90
- **Options:** A jump automatically · B small dismissable banner · C ignore until the book is reopened
- **Choice:** **B**
  - When a sync poll brings a `currentPosition` saved by **another device** that differs from the open page, show a small banner: "You reached page 90 on Phone · Jump there" — nothing moves unless the user taps it; the banner can be closed
  - If the device label is unknown, say "on another device"
  - Highlights, bookmarks, and notes from other devices simply appear in the open book
  - Reading-settings changes from other devices apply the **next time the book opens** (no text reflow mid-read)
  - With D083: this device's auto-saves behind 90 are ignored (forward-only) — that is not shown as a save error; pressing **Save progress** here is intentional and wins
- **Implications:** ReadingProgress records which device last set `currentPosition` (e.g. `lastDeviceId`) so the banner can name it
- **Rejected:** A — loses the user's place mid-sentence; C — the user keeps reading an old place with no hint
- **Why:** Same idea as Kindle's sync prompt: tell, don't yank

---

## D093 — Bookmark labels are editable (extends D027)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** DATABASE had an optional bookmark `label`, but the API had no way to edit it and no `bookmark.updated` event
- **Options:** A no labels · B label only when creating · C editable label
- **Choice:** **C**
  - `PATCH /bookmarks/:id` edits the label (the position is not editable — delete and re-add)
  - New event `bookmark.updated`
  - Same LWW-per-record and tombstone rules as other annotations (D050)
  - No label → the UI shows the page (PDF) or chapter name (EPUB)
  - Max label length set at implement
- **Rejected:** A — weak for students and researchers; B — delete + re-add to fix a typo
- **Why:** One endpoint and one event; fits D027 ("annotations shouldn't be create-only")

---

## D094 — Self-serve account deletion in V1; data export later

> Current sign-in rules: **D106** and **D117** (Google, or email and password). Details below are historical.

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Public signup means deletion requests will come. India's DPDP Act gives users a right to have their personal data erased. App stores require in-app account deletion for apps with signup — this matters once Expo arrives (D070)
- **Options:** A self-serve deletion in V1, export later · B both in V1 · C neither (handle by email)
- **Choice:** **A**
  - Settings → **Delete account** → re-enter password → confirm
  - Server deletes every storage object the user owns (books, covers, pending uploads), then the User row; database rows owned by the user are removed by cascade from User
  - All sessions are deleted, so every device is signed out
  - A failed object delete goes to the same retry path as book delete (D088) — never a silent orphan
  - Password re-entry is rate limited like login (D090)
  - Built in **step 1b** (reuses the book-delete cascade); tables added in later steps must cascade from User too
  - **Export later** (P022) — technical users can already pull their data through the public API
- **Implications:** Exact legal duties (what must be kept, for how long) are checked with the lawyer review (P007)
- **Rejected:** B — extra V1 scope; C — doesn't scale and is weak for DPDP and app-store rules
- **Why:** Small cost now (reuses delete logic); avoids a painful retrofit later

---

## D095 — Showcase off by default; books shown only by per-book opt-in (refines D005/D006)

- **Status:** approved (amended 2026-12-06 — username + covers locked at M6)
- **Date:** 2026-11-25
- **Context:** D005/D006 said the showcase exists and highlights are opt-in, but not whether the profile starts on or which books appear
- **Options:** A off by default; per-book opt-in once turned on · B off by default; all books shown, user hides some · C on by default
- **Choice:** **A**
  - Showcase profile is **off** for new users
  - Turning it on shows **no books** until the user picks them one by one
  - A chosen book shows title, author, progress, and a **typographic cover** (same `BookCover` as the library)
  - Highlights are **not** on the public page in V1 (D006 amended 2026-12-08)
  - Turning the profile off hides it entirely
  - **Profile address:** pickable `showcaseUsername` → public URL `/u/:username` (unique, lowercase `[a-z0-9_]{3,32}`; reserved slugs blocked)
- **Rejected:** B — every new upload would appear publicly by default; C — private titles (health, religion, work) exposed without asking; UUID-only URLs (harder to share)
- **Why:** Titles in a personal library can be private, and listing every upload works against the copyright posture (D011)

---

## D096 — Scaffold tooling for step 0 (resolves P021)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Step 0 needed concrete tool choices: package manager, Node version, test runner, local database/storage, lint, Express version, project folder, git
- **Choice:**

| Choice | Pick |
|---|---|
| Package manager | **npm workspaces** (`apps/web`, `apps/api`) — no pnpm/Turborepo |
| Node version | **Newest LTS supported by both Vercel and the API host**, pinned in `.nvmrc` + `engines` (exact version checked at step 0) |
| Tests | **Vitest** for unit + integration; **Playwright** for the few E2E smoke tests (D074) |
| Local Postgres + storage | ~~Docker Compose (Postgres + MinIO)~~ → **replaced by D099**: Neon for the dev database, cloud dev bucket for storage |
| Lint/format | **ESLint + Prettier** |
| Express | **Express 5** (async errors reach the error handler; Better Auth supports it) |
| Project folder | **Move out of OneDrive** to a path without spaces (e.g. `C:\dev\book-reading`) before step 0 — OneDrive syncing `node_modules` causes slowness and locked files |
| Git | **`git init` at step 0**; first commit and the public GitHub repo only when the human says (RULES §11) |

- **Rejected:** pnpm/Turborepo (extra tools for 2 apps); Jest (more setup for TypeScript); keeping the project inside OneDrive
- **Why:** Fewest extra tools, TypeScript-first
- **Amended by D099:** no Docker on the PC
- **Amended 2026-11-25 (human):** project folder stays in the OneDrive `web dev` folder — not moved

---

## D097 — Takedowns and disables run as owner-only scripts with a moderation record (refines D068)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** D068 requires removing reported books and disabling repeat infringers, but not who does it or how
- **Options:** A owner-only scripts + a record per action · B admin role + admin pages · C hand-written SQL in the database console
- **Choice:** **A**
  - Scripts such as `npm run admin:remove-book` and `npm run admin:disable-user` (exact list at implement)
  - Each run writes a **`ModerationAction`** row: what was done, to which user/book, why, by whom, when
  - Remove book = the normal delete-book flow (cascade + storage object) + the record
  - Disable user = set `disabledAt` + reason, delete all sessions (signed out everywhere); login is then refused with a clear error (e.g. `ACCOUNT_DISABLED`); data is kept, not deleted
  - Repeat valid complaints are counted from `ModerationAction` rows (threshold with P007)
  - Only the human runs these against production — agents never do
  - Built in step 1b (uploads create the copyright risk — D090)
- **Later:** Admin pages if report volume grows
- **Rejected:** B — a whole admin UI and role for a solo owner with low volume; C — unreviewed one-off commands, no record
- **Why:** Scripts are reviewed code; the records make repeat-infringer decisions provable

---

## D098 — Public API keys: personal keys, two levels, hashed (resolves P019, completes D067)

- **Status:** approved design; **deferred out of V1 ship** (amended 2026-12-05)
- **Date:** 2026-11-25
- **Context:** D067 deferred the API key design to Phase 12. Already fixed: scripts use bearer API keys, not cookies (D042/D067); verify-only credentials are stored hashed (D081). Human decided V1 only needs **webhooks** for Integrations; normal reading uses the app UI + session cookie. Keys can return when script access is actually needed.
- **V1 ship:** Webhooks only. No create/list/revoke UI, no `/api/v1/api-keys`, no `Authorization: Bearer rs_…` auth. REST stays under `/api/v1` for the **browser session** (D080). `ApiKey` table may remain in the schema for a later milestone.
- **Choice (when built):**
  1. **Who:** **personal API keys** — a user makes keys for their own scripts; a key only reaches that user's data. No OAuth apps in V1
  2. **Format + storage:**
     - Short product prefix + 32 random bytes (e.g. `rs_…`); stored as **SHA-256** hash; shown **once**; UI shows prefix + last 4
     - Plain SHA-256 (not bcrypt) — 32-byte random keys aren’t guessable
  3. **Levels:** **Read-only** or **Read & write**; keys can **never** manage keys, account/auth, devices, or webhooks (Integrations = session only)
  4. **Reaching the API:** same `/api/v1` routes; cookie **or** Bearer key (key wins if both present); key never in URL; CORS closed
  5. **Lifecycle:** Settings → Integrations; expiry 30/90/365/never (default 90); revoke instant; max keys small (P018)
  6. **Rotation:** create new key, swap, revoke old — two keys at once is the grace window
  7. **Limits:** per-key + per-user rate limits; idempotency on mutations; writes emit events/webhooks/sync; record key id where a device would appear
- **Rejected:** OAuth apps in V1; JWT keys; unprefixed keys; no scopes; rotate-with-grace button; keys in URLs
- **Why (design):** least privilege, instant revoke, no readable secrets at rest. **Why deferred:** no in-product automation needs script login yet; webhooks cover “notify my URL”

---

## D099 — No Docker: Neon for the dev database, cloud bucket for dev storage (amends D029 local part, D096)

- **Status:** approved
- **Date:** 2026-11-25
- **Context:** Human doesn't want Docker on the PC. D096 already named cloud free tiers as the fallback; the dev database had to be picked for step 0
- **Options (database):** A Neon free cloud Postgres · B PostgreSQL Windows installer
- **Choice:**
  - **Nothing runs in Docker on the developer PC**; Docker Compose and local MinIO are dropped
  - **Dev database = Neon** free tier (pick the nearest region): one branch for development, a separate branch for local integration tests so tests never wipe dev data
  - **Dev file storage = a cloud S3-compatible dev bucket**, vendor chosen at step 1b together with P001 (candidates per D076: B2 / R2 / Supabase). Not needed before uploads
  - **CI (D075):** integration tests use a temporary Postgres on GitHub's machines — nothing on the PC
  - The human creates the Neon account and pastes connection strings into `.env` (gitignored); agents never handle them. `.env.example` lists variable names only
- **Accepted costs:** needs internet while coding; the first query after idle time is slower while Neon wakes up; small free storage (plenty for dev)
- **Rejected:** Docker Compose (human preference); B — another always-running program on the PC
- **Why:** Zero installs, and Neon is already a production candidate (D076), so dev matches prod

---

## D100 — Neon project setup: Neon Object Storage for dev files, `neon.ts`, Neon env names (refines D099)

- **Status:** approved (human ran Neon's setup with Postgres + Object Storage, 2026-11-25)
- **Date:** 2026-11-25
- **Context:** Neon's free plan now includes S3-compatible Object Storage (signed PUT/GET URLs, CORS, Singapore region). The human set up the Neon project with Postgres + Object Storage and asked the agent to wire it
- **Choice:**
  - One Neon project `book-reading` in **aws-ap-southeast-1 (Singapore)**: Postgres + Object Storage; Neon Auth **off** (Better Auth stays, D039)
  - Dev file storage = Neon bucket **`books`**, **private**, declared in `neon.ts` (infrastructure as code); CORS allows the web origin
  - `neon deploy` pulls Neon env into the repo-root `.env.local`; the API maps Neon's names (`DATABASE_URL_UNPOOLED`, `AWS_*`) onto ours (`DIRECT_URL`, `S3_*`) in `apps/api/src/load-env.ts`
  - For now development uses Neon's **`production` branch** (deviation from D099's `dev`/`test` branches) — create a `dev` branch before the first deploy
  - Production storage vendor stays **P001**: free limits (5 GB storage, 5 GB/month egress) are fine for development, tight for launch
- **Rejected:** Postgres-only now and a separate storage vendor at step 1b — more accounts for no gain during development

---

## D101 — Product name: Readshelf

- **Status:** approved
- **Date:** 2026-11-27
- **Choice:** Public product name is **Readshelf**. Repo/folder may stay `book-reading`; Neon project id may stay `book-reading`. User-facing copy, brand wordmark, titles, and auth `appName` use Readshelf.
- **Why:** Human chose the name

---

## D102 — Reader intent: Read vs Skim (amends D050 furthest)

- **Status:** approved
- **Date:** 2026-11-27
- **Choice:** Reader top bar has **Read** (default) and **Skim**:
  - **Read** — auto-save may raise `furthestPosition` / library % (existing D050).
  - **Skim** — auto-save still updates **continue-here** (`currentPosition`, forward-only rules), but **does not** raise furthest / %. Skimming, pausing on an interesting bit, then moving on must not inflate completion.
  - **Leaving Skim → Read** jumps back to the place you were when you entered Skim (and restores continue-here there). **Save** while Skimming updates that return point to the current place.
  - **Save progress** sets both the continue point and furthest to the saved place (D108), even while Skim is on. **Log reading** keeps furthest max-only (D091).
- **Rejected:** Dwell-time gate alone (interesting skim-stops last longer than a few seconds and would still inflate %); hard “never count anything in Skim” including continue-here; staying at the skim tip when switching back to Read
- **API:** `PUT /books/:id/progress` accepts `raiseFurthest` (default `true`); ignored when `intentional` is true. See D108 for intentional furthest and `preserveFurthest`.
- **Why:** Human: skim + optional deep-read of a topic ≠ “I’ve read this far”

---

## D103 — Google-only authentication (supersedes password/email parts of D039–D041, D086, D094)

> Amended by **D106** (2026-12-16): email/password returns alongside Google; Settings linking.

- **Status:** approved by human, 2026-12-08 — **amended by D106**
- **Choice:** Google OAuth through the existing self-managed Better Auth + Prisma setup. No password login, reset/change-password UI, verification emails, or SMTP dependency. Request only OpenID identity, email, and profile.
- **Registration:** explicit Create account flow with terms acceptance carried in OAuth state and checked by the server. Returning users use Sign in. Only Google's verified-email identities are admitted; uploads retain the verified-email guard.
- **Existing accounts:** retain stable user IDs through Better Auth's verified-email linking; both local and provider emails must be verified. Never delete user data as part of the auth migration. Human reports the sole test account already deleted; inspect leftover storage read-only before any cleanup.
- **Deletion:** Google sign-in again when the session is older than five minutes, then explicit confirmation of the current account email. Reauthentication is bound to the original user; choosing a different Google account cannot authorize deletion. File deletion/retry and cascading rows remain as D094.
- **Operations:** support/abuse mail is received and answered manually by the owner. Automatic email delivery is deferred. Google OAuth credentials and public callback configuration are required before login works.
- **Scope:** implement and raise a PR; no production deployment or storage wipe. Free background scheduling and environment separation are guidance pending hosting choice. Public signup remains the existing product policy; a closed-beta allowlist is a separate decision.

---

## D104 — Redesign identity, responsive coverage, and equal reading/study priority

- **Status:** approved by human in the redesign discussion; reader priority and revised reference-image palette confirmed 2026-12-10
- **Date:** 2026-12-10
- **Choice:**
  - Use the owner's reference-image palette: orange `#F0944F` as the restrained brand accent, near-black `#0D0D0D` as the dark foundation, and light gray `#EFF0F3` as the light foundation. This supersedes the cobalt-blue proposal and the earlier warm-paper/green direction. Preserve accessible text contrast and separate book themes.
  - Reading books comfortably and studying with highlights/notes have **equal priority**. Both must be easy to use across mobile, tablet, and desktop.
  - Improve reader usability while preserving PDF/EPUB differences, Read/Skim, saved progress, annotations, and sync semantics.
  - Public acquisition work should include useful SEO content; final keywords, feature-page routes, and showcase indexing policy still need definition.
- **Scope:** Record durable context in `apps/web/PRODUCT.md` through Impeccable initialization. UI implementation follows in scoped design work; the existing house skill and tokens are not yet migrated. Catalog and personal API keys remain deferred.
- **Why:** The owner selected the orange/near-black/light-gray reference palette after rejecting cobalt blue; requested full device support, a substantially better reader, and discoverable public pages; explicitly chose equal reading and studying priority.

---

## D105 — Open-book authentication, reading-first messaging, and confirmed reader behavior

- **Status:** approved requirements from the owner; exact mockup pixels remain proposed for review
- **Date:** 2026-12-10
- **Choice:**
  - Sign-in/sign-up are one open-book spread: left page explains the product; right page contains authentication (email/password + Google per D106). Mobile becomes one page. Preserve D103/D106 consent and OAuth behavior.
  - Position Readshelf around reading books and continuing across devices. File-format names remain in useful compatibility/control guidance, not the primary marketing/auth pitch. Earlier PDF/EPUB-focused SEO route ideas remain unapproved.
  - Reading and studying retain equal priority (D104). Annotations open beside the book on demand and remain open during desktop/wide-tablet studying. Mobile defaults to vertical scroll, with page turning available.
  - Produce a detailed repository design handoff and review visuals before implementation. First implementation slice: shared foundation and auth, followed by the confirmed reader plan.
- **Artifacts:** `docs/DESIGN_PLAN.md`, `docs/design/mockups.html`, and `docs/design/previews/`; product context in `apps/web/PRODUCT.md`.
- **Boundaries:** mockups use illustrative content and no backend connection. No application implementation, new auth provider, catalog, API keys, deployment, or commit is authorized by producing the plan. Existing privacy and reader progress rules remain binding.

- **Implementation approval, 2026-12-10:** owner supplied `readshelf_sign_in_sign_up_open_book_spread.html` and asked to build both auth pages with consistent dark mode and responsive checks. Adopt the white book in both themes, single paper page on mobile, orange ribbon, stacked edges, compact wordmark, sans auth heading, and outlined Google action. Retain existing Literata / Source Sans 3. Use real OAuth/legal routes instead of reference demo interactions. This approval supersedes the earlier planning-only boundary for auth; unrelated scope remains deferred.

- **Library reference approval, 2026-12-10:** owner supplied `readshelf_library_library.html` and requested implementation. Adopt its responsive sidebar/shelf, search, grid/list views, compact resume strip, neutral covers, orange progress, touch-accessible menus and theme-aware states. Keep real existing actions and omit demo controls/placeholder navigation. Resume uses the existing server-saved position and progress timestamp exposed additively on `GET /books`; no progress-write or schema changes.

- **Public showcase reference approval, 2026-12-10:** owner supplied `public-showcase.html` and requested implementation. Adopt its minimal public top bar (wordmark, theme toggle, create-your-own-shelf link), profile header with a real factual summary, All / In progress / Finished filter, four calm paper-tone typographic covers, per-book progress line, and honest empty/not-found/error states. Keep D095 exactly as decided: profile off by default, per-book opt-in, books + progress only, and no files, highlights, notes, downloads, or in-app links from the public page. The reference's dev-only state switcher, mock data, and JetBrains Mono dependency are excluded; dates/percentages use the existing mono token. Public covers use dedicated `showcase-cover` styles instead of the library's cloth `BookCover`, whose only remaining usage was this page, so that component and its cloth tokens were removed. `robots: noindex` keeps a switchable shelf out of search results (showcase indexing policy remains open under D104).

---

## D106 — Email/password alongside Google with Settings linking (amends D103, D094, D105)

- **Status:** approved by human in discussion 2026-12-16; implemented same day
- **Choice:** Keep **both** email/password and Google on sign-in and sign-up. One Readshelf account per email (Better Auth normalization: lowercase; no invented Gmail dot/plus rules).
- **Settings:**
  - Google-only accounts (no credential password): show **Set password** (fresh session required; no current-password prompt). After setup, show **Change password**.
  - Email/password accounts without Google: show **Connect Google** (explicit `/link-social`; Google verified email must match the account email).
  - Accounts with both: show Change password and Connected Google.
- **No silent merges:** `accountLinking.disableImplicitLinking: true`. Matching email alone never links or creates a second account. Google-only users who try password signup are refused; password users who try Google before linking get `account_not_linked` and must sign in then Connect Google.
- **Verification / SMTP:** Password reset and verification emails stay disabled (no SMTP). Password-only signups start unverified; uploads stay gated until email is verified (typically by connecting Google). Linking Google with a matching verified email marks the local email verified.
- **Deletion:** Password accounts confirm with password + typed email. Google-only accounts keep fresh Google reauth + typed email (D094/D103).
- **Out of scope:** Google disconnect UI, forgot-password email, automatic merge of any pre-existing duplicate rows (report only).

---

## D107 — Fullscreen and one/two-page reader views

- **Status:** approved by human, 2026-12-16; both EPUB and PDF included.
- **Choice:** Keep Scroll and Pages, with a visible 1 page / 2 pages choice in paginated mode. Remember the page-view preference per book. Use one page below 900px of available reading space without overwriting the saved choice.
- **PDF:** Show consecutive pairs (1–2, 3–4, …), with an unpaired last page. Turn by spread; explicit page/search/annotation jumps retain their exact target. Fit measures the visible pages, including mixed page sizes. Rendering a facing page alone does not advance saved progress.
- **Fullscreen:** User-triggered browser fullscreen, with an in-app focus fallback when unsupported. Hide reader chrome after inactivity; reveal with pointer movement, touch, or keyboard. Escape exits; controls remain available to keyboard users. Do not restore browser fullscreen on book reopen (requires user activation). Keep text-selection double-click behavior.
- **Scope:** Small reader control cleanup, existing themes, annotations and Read/Skim behavior. Forgot password, broad redesign, commit and deployment remain outside this slice.

---

## D108 — Explicit Save moves the furthest point to the saved place (amends D050, D102)

- **Status:** approved by human, 2026-12-17. No new modal or undo.
- **Choice:** An explicit **Save progress** write sets both `currentPosition` and `furthestPosition` (and therefore library %) to the saved place — including backward when the reader deliberately moves back and saves. A Save is the reader declaring "this is my place now".
- **Unchanged:** Auto-save (debounce/flush/profile hide) keeps D050/D102 — forward-only current, furthest only raises (Read intent, max) and Skim never raises it. Scrolling back without pressing Save never lowers anything. Paper/offline logs keep furthest max-only (D091).
  - **Internal restore:** leaving Skim restores the pre-skim continue point with `preserveFurthest: true` on the intentional write, so the high-water mark is kept (max with the restored point) rather than lowered.
- **API:** `PUT /books/:id/progress` accepts `preserveFurthest` (default `false`); meaningful only with `intentional: true`.
- **Why:** Human, 2026-12-17: a clicked Save is intentional, so the furthest marker, lighter rail and library % must not sit ahead of the saved point; a reader who wants to keep an older furthest simply does not press Save while behind it.

---

## D109 — Core quality: Google consent dialog, reader skeleton, reliable sessions, Home activity (amends D047, P014)

- **Status:** approved by human via implementation plan, 2026-12-19.
- **Scope (in):**
  1. **Google signup consent** — email signup keeps the page checkbox. **Continue with Google** may open an accessible consent dialog when consent is missing (rights acknowledgement + Terms/Privacy, unchecked checkbox, Agree and continue). Cancel closes without OAuth; already-accepted consent proceeds directly. Server enforcement, safe return URLs, returning-user sign-in, duplicate-submit guards unchanged.
  2. **Reader loading** — quiet page-shaped skeleton during download, renderer init, and saved-position restore; real download % when known; remove skeleton only when the saved location is ready; Back to Library + failure/retry retained; respect reduced motion and themes. Feedback only — not a promise of faster downloads.
  3. **Reliable session tracking** (amends D047 / replaces P014 idle cutoff) — start only when the reader is ready and visible; one check-in every **60s** while visible; stop on hide/nav/unmount with a final `keepalive` attempt; remove the unconditional 30-minute cutoff. Server timestamps; credit only confirmed time; gaps **> 90s** close at last confirmed and start a new session when connectivity returns (never credit the gap). Starts/check-ins/ends retry-safe and concurrency-safe; webhooks only for starts/ends. Tracking failures never block reading or change progress. Overlapping browser sessions: count each wall-clock interval once; attribute overlap to the most recently started session (`startedAt`, then session `id` tie-break); same rule for overall and per-book totals.
  4. **Private Home + optional public activity** — `/home` in nav and protected routes; default post-sign-in destination (explicit destinations such as reader deep links preserved). Private summary: time today / this Mon–Sun week / all time, current + longest streak, heatmap of latest 365 calendar days; day detail with per-book minutes (browser vs paper); owners see their own titles regardless of showcase visibility. One account timezone (browser-detected initially, UTC fallback; editable in Settings) drives private and public calendar grouping; changing it recalculates consistently. Midnight-crossing browser sessions split between days; paper-log minutes land on the log’s date (no minutes → no time); paper logs are user-entered (no automatic overlap detection). A streak day needs ≥ **60s** combined reading; current streak may end today or yesterday. Keep valid completed historical sessions; exclude unfinished legacy sessions; note that older tracking may be incomplete. Book deletion still cascades activity and recalculates. **Share reading activity** is a separate opt-in (off by default), effective only while the showcase is enabled; publishes dates/minutes including anonymized private-book totals. Public API redacts private book ids/titles/authors/notes/files/exact timestamps; titles only for showcase-visible books; others combine as **Private books**. No persistent response caching on public activity; disabling sharing stops subsequent access immediately.
- **Excluded:** book caching, local progress backups, file prefetch, SSE, visible timers, speed estimates, swipe changes, PDF fast-scroll rendering changes, goals/gamification, covers/export/visual SEO pages, Vercel logout diagnosis.
- **Data:** additive migration — account timezone + public-activity opt-in; session `lastConfirmedAt`, checkpoint sequence, retry-safe client session key; ownership/date indexes. Extend session start/end; add checkpoint under `/api/v1/books/:id/sessions/:sessionId`. Authenticated activity summary/day-detail + activity settings; separately gated public showcase activity. Durations in seconds (UI formats minutes). Server-authoritative aggregates; no per-book query loops; `userId` scoping preserved.
- **Why:** Improve signup clarity and loading feedback; make reading-time statistics trustworthy before Home; keep progress/sync/Save/Read-Skim behavior unchanged.
- **Amends:** D047 (simple sessions → checkpointed confirmed time); P014 (30-minute idle end removed in favor of visibility + 60s check-ins + 90s gap rule).

---

## D110 — Private Analytics page, heatmap repairs, and Settings analytics section

- **Status:** approved by human via implementation plan, 2026-12-20.
- **Navigation:** Keep `/home` as the default sign-in destination and keep its reading summary, streaks, heatmap, and day detail. Add a separate `/analytics` page. Navigation order: Home, Library, Analytics, Settings. Analytics is protected and is an allowed sign-in return destination. Analytics is excluded from search indexing.
- **Analytics contents:** reading time today, this Monday–Sunday week, and all time; current and longest streak; books complete; saved PDF progress; the last 365 days heatmap with day breakdown; and a book progress list.
- **Metric meanings:**
  - Completed books: books currently classified complete by the library rule, stored `percentComplete >= 100`. This is a current count, not a historical completion counter.
  - Saved PDF progress: saved `furthestPosition.page`, clamped to `0…totalPages`, summed across current PDFs with valid extracted totals. The heading is “Saved PDF progress”.
  - EPUB progress: the stored completion percentage, bounded to 0–100. No EPUB page count is invented.
  - Missing or invalid extracted totals show “Progress unavailable” and are excluded from PDF aggregate totals.
  - Deleted books are excluded. An explicit backward Save can reduce these totals (D108).
  - Progress reflects the saved place. It does not count every page visited or reread.
- **Privacy:** `GET /api/v1/activity/books` requires a session, is owner-scoped, and sends `Cache-Control: private, no-store`. Completed-book and saved-progress analytics are private and are not added to public showcase responses.
- **Public activity:** existing optional public reading-activity sharing continues unchanged, including accounts that already opted in. Sharing stays off by default and still requires the showcase to be enabled.
- **Heatmap:** Monday-first weeks, account timezone for today, keyboard navigation with one tab stop, a labeled date input, and readable labels including activity below one minute. Private and public day-detail routes reject impossible calendar dates with `INVALID_DATE`.
- **Settings:** section order is Account, Reading, Analytics, Appearance, Devices, Integrations, Danger zone. Timezone controls move to Analytics. This pass changes grouping and functional behavior; the broader visual redesign remains separate.
- **Data:** no migration and no new dependency.

---

## D111 — Round 5 visual identity (supersedes the D104 palette and D105 fonts)

- **Status:** approved by human, 2026-12-24
- **Choice:** The Round 5 Doop design (canvas `-HkEGUxP55`, style guide `r5-design-system`) is the app's look. Ink-blue accent `#3451D1` (dark `#8FA3FF`) on paper `#F6F6F3` / near-black `#0B0B0D`, the `r5-*` tokens in `apps/web/src/app/globals.css`, Geist for interface text, Literata for book titles and reading. Desktop has a top bar with a pill nav; mobile has a floating dock. Covers are typographic unless the book has an extracted or uploaded cover. Error buttons say "Try again".
- **Supersedes:** the orange `#F0944F` palette in D104 and the Literata/Source Sans 3 interface fonts in D105. The open-book auth spread (D105) stays.
- **Why:** The owner reviewed and approved the Round 5 canvas.

---

## D112 — Custom cover upload (extends D033)

- **Status:** approved by human, 2026-12-24
- **Choice:** In the edit-details dialog, owners can upload a cover image ("Upload cover" / "Change cover") or remove it ("Remove cover"). JPEG, PNG or WebP only, checked by magic bytes, max 2 MB. The file goes to private storage under the owner's key, and its size counts toward the library quota. An uploaded cover replaces the extracted one. Removing it returns the book to its typographic cover. Covers are deleted with the book or account.
- **Privacy:** covers are served only to the owner through short-lived URLs. The public showcase keeps typographic covers (D095 unchanged).
- **Why:** The owner wants their own covers instead of published artwork or plain blocks.

---

## D113 — Home vs Analytics split, and one section-scoped search (amends D110)

- **Status:** approved by human, 2026-12-24 ("Home and Analytics both look the same"; "keep one search in the navbar, searching the section we are in")
- **Home:** the place to get back to reading. Continue reading (recently read books with covers, progress and a Resume action), a short summary of today, this week and the current streak, and a link to Analytics. The 365-day heatmap and day breakdown move off Home.
- **Analytics:** keeps everything in D110 (totals, streaks, completed books, saved PDF progress, 365-day heatmap, day detail, book progress list).
- **Search:** one search box in the top bar (Ctrl K / ⌘K focuses it). It searches the section you are in: Library filters books, Settings filters settings sections. The separate search box on the Library page is removed. On mobile the same search sits at the top of each searchable page.
- **Why:** The two pages repeated each other, and two search boxes on Library did the same thing.

---

## D114 — Offline reading: quick log, timer, paper pages, editable logs (extends D007, D021, D091)

- **Status:** approved by human, 2026-12-24 (menu "B", a button on each book, all improvements including the timer, and a "Start offline reading" button)
- **Name:** the action is called "Log reading" everywhere. Home no longer explains it in text.
- **Where:** a round button on every Library book, the three-dot menus (Read and Log reading are the two large actions), the reader menus, and **Start offline reading** on Home. That button opens a chooser: pick a book, then Start timer or "I already read, log it"; "Upload a new book" is the last row.
- **Log sheet:** big editable page number with a slider, "Finished the book", time and day chips, note behind "Add note". No boxed form fields.
- **Paper pages:** the owner enters the page count of their paper copy once (`Book.paperPages`). Logs then use its page numbers and the server converts the share to a PDF page or EPUB place. It never replaces the extracted `totalPages` (D034). EPUB percent and PDF page numbers stay available.
- **Timer:** one per browser, kept in localStorage as a start time, so it survives reloads and closed tabs. It does not sync between devices. Stop opens the log with the minutes filled in; nothing is saved until the owner saves.
- **Past logs:** can be listed, edited and deleted. Each log remembers the place before it. Editing or deleting restores that place only while the saved place is still exactly where the log put it, so later reading is never rewound. Logs made before this change can be edited or deleted, but deleting them does not move the place.
- **Menus:** all dropdown menus use softer corners.
- **Why:** the owner found the boxed form and menu dated, and a wrong log could not be fixed.

---

## D115 — Landing page: colour bands and one-time animations

- **Status:** approved by human, 2026-12-25 (option A, all animations, micro-animations, webhooks removed)
- **Sections:** full-width bands alternate between plain, soft grey and light ink-blue; the closing call to action is a solid ink-blue band.
- **Animations:** each illustration plays once when it scrolls into view, telling what that feature does. No loops, no scroll hijacking, no new library. Reduced motion shows the finished page.
- **Micro-interactions (approved 2026-12-25, all seven):** the top menu marks the current section; the hero highlight and its note answer each other; four highlight colours can be tried; the heatmap shows a day label; "Jump there" slides to the page; switching a book on puts its cover on a mini public shelf; the sun and moon turn when the theme changes (everywhere the button appears). Hover effects that carry information also work by tap.
- **Exception:** landing animations may run about 200–900ms. The app and reader keep the 150–180ms rule.
- **Webhooks:** no longer mentioned on the landing page. The feature stays in Settings.
- **Why:** the owner found the page read as one long sheet with no clear sections.

---

## D116 — One realistic open book for auth and landing

- **Status:** requested by human, 2026-12-25 ("make them more realistic", on phone, tablet and laptop)
- **Look:** cloth cover, visible page stack, warm paper that curves into the fold, shading at the fold and a silk ribbon that hangs out below. No even border or large rounded corners, which read as a tablet.
- **Layout:** laptop and tablet show both pages. Phones show the right page, and the left page runs off the screen edge.
- **Where:** sign-in, sign-up, the landing hero, and the Notes section below 1024px. All use `components/open-book`.
- **Hero text:** continuous wording from Middlemarch, chapter 20 (public domain). The progress bar sits under the book, not on the page.
- **Dark mode:** the page around it is dark, but the book stays cream paper in dim light with dark ink, a navy cover and a navy ribbon. The owner found the dark-paper version not good.
- **Auth fits the screen:** the sign-in and sign-up book is compact so it shows without scrolling on common laptop and phone windows; tall windows (768px wide and 920px high or more) get the roomier spacing.
- **Replaces:** the short ribbon at the top of the page and the plain white pages in `DESIGN_PLAN.md` section 4.1. Still no page-flip, tilted 3D or paper grain.

---

## D117 — New accounts: Google, or email and password (keeps D106)

- **Status:** decided by the owner 2026-12-25. The agent had made sign-up Google-only during the audit fixes; the owner reversed it.
- **Choice:** Sign-up works with Google or with email and password, as before. Terms must be accepted either way.
- **Known gap, accepted for now:** no confirmation or reset emails. An email account stays unconfirmed until Google is connected in Settings, and a forgotten password can't be reset. Someone could also register an address that isn't theirs.
- **Uploads (amends D041):** no confirmed email needed for books or covers (owner, 2026-12-25). A public page and webhooks still need one. Storage and rate limits per account stay the guard against throwaway accounts.
- **Later:** "Forgot password" and confirmation emails, when the owner asks.
- **Also:** A public page needs a confirmed email. Names that look official (`readshelf`, `support`, `security`, …) can't be claimed.

---

## D118 — Webhooks are on; delivery is stricter (amends D060, D061, D066)

- **Status:** the agent first set webhooks off; the owner turned them back on (2026-12-25)
- **Choice:** `WEBHOOKS_ENABLED` is `true` by default; `false` is an off switch. While off, nothing is queued or sent and Settings says "not available yet".
- **Delivery:** the host is looked up once and only those checked public addresses are used, on port 443, without redirects. 10 tries over about 24 hours. At most 8 deliveries at once, 2 per user, 1 per address. An address that fails 10 times in a row over a day is switched off and says why. After a secret change, both secrets sign for 24 hours.

---

## D119 — The API only answers the web app (amends D064, D080)

- **Status:** chosen by the agent under "fix all the things" (2026-12-25); not confirmed one by one
- **Choice:** Vercel and Render share `PROXY_SHARED_SECRET`. The web app adds it and the visitor's real address to every `/api` call; the API refuses anything without it (except `/health`). Required in production.
- **Why:** Otherwise every visitor shares one rate limit, and anyone calling the API host directly could invent an address.
- **Also:** changes are only accepted from our own origin, and sign-in bodies are limited to 32 KB.

---

## D120 — Uploads are copied before they are checked (amends D088)

- **Status:** chosen by the agent under "fix all the things" (2026-12-25); not confirmed one by one
- **Choice:** The browser uploads to a holding key. Finalize copies the file to a new private key, checks the copy and keeps only that. The holding file is deleted once its link can no longer work. Finalizing twice returns the same book, and an unfinished upload can be cancelled.
- **Why:** The upload link keeps working for 10 minutes, so a checked file could be swapped or a deleted one could come back.
- **Book checks** run one at a time in a separate worker thread with strict limits, so a harmful file can't stop the API.

---

## D121 — Limits and how long data is kept (amends D087)

- **Status:** chosen by the agent under "fix all the things" (2026-12-25); the owner confirmed removing old records, not the limits
- **Limits per user:** 1,000 books, 50 devices. Per book: 5,000 highlights, 5,000 notes, 1,000 bookmarks, 2,000 reading logs. Code: `LIMIT_REACHED`.
- **Kept:** activity events and webhook history 90 days; retry records 7 days; devices unused for a year are removed; expired sign-ins are removed. Reading time, progress and logs stay.
- **Deleted highlights, notes and bookmarks** lose their text at once. Only "this was deleted" stays, for other devices.

---

## D122 — "Sign out" on another browser really signs it out (amends D048)

- **Status:** chosen by the agent under "fix all the things" (2026-12-25); not confirmed one by one
- **Choice:** Settings lists the real sign-in sessions, and ending one stops it immediately. The Device row is now only a name for sync messages.
- **Retries (amends D045, D087):** a request reserves its key first, so two copies can't both run. Only successful answers are replayed; after a failure the same key really tries again.
- **Reading time (amends D109):** the gap limit is 150 seconds, so one missed 60-second check-in no longer ends a session.

---

## D123 — Daily review of your own highlights (Home)

- **Status:** approved by human, 2026-12-27 ("yes do these")
- **Choice:** Home shows a "Today's highlights" card with up to **5** of the reader's own highlights each day (their timezone, D109). Picked by the server, the same set all day on every device.
  - **How they are picked:** each book's chance follows its share of the reader's highlights; a highlight shown recently is much less likely to come back; discarded highlights and books set to "never" are skipped. Deleted highlights never appear.
  - **Card actions:** Keep (next card), Discard (never in review again; the highlight stays in the book), Favourite (star), Less from this book / Never from this book, Open in book (jumps to the passage).
  - **Done for today:** after the last card, a calm "That's today's review" message. Nothing else to do; no email, no push, no extra streak.
  - **Empty state:** fewer than 1 highlight → a short line explaining that highlights made while reading show up here.
- **Data:** per-highlight review state (last shown day, times shown, discarded, favourite) and a per-book review frequency (normal / less / never). Scoped by `userId`.
- **Why:** the best-loved Readwise feature, built from data Readshelf already stores, at no running cost.

---

## D124 — Export highlights and notes

- **Status:** approved by human, 2026-12-27. Resolves part of P022 (full JSON account export stays later).
- **Choice:** per book: **Copy as Markdown**, **Download Markdown (.md)**, **Download CSV**. From Settings: the same for **all books** in one file.
  - **Contents:** title, author, then highlights in reading order with colour, place (page or chapter, printed page when known), the note attached to each, then page notes and bookmarks.
  - Markdown is plain and Obsidian/Notion friendly; CSV has one row per item with a header row.
- **API:** generated on the server, scoped by `userId`, rate limited. Deleted items are never exported.

---

## D125 — One page with all highlights

- **Status:** approved by human, 2026-12-27
- **Choice:** a **Highlights** page in the app menu. Every highlight from every book, newest first, loaded in pages.
  - **Find:** search the highlight text and attached notes; filter by colour, book and favourites.
  - **Each row:** text, colour, book, place, note; actions Open in book, Favourite, Copy.
  - Uses the same favourite as D123.

---

## D126 — "Back to where I was" button, with auto-save paused

- **Status:** approved by human, 2026-12-27 (amends D050, D102 for this case only)
- **Choice:** after one **big jump** (more than about 2 pages, or another chapter) made with Contents, a bookmark, an annotation, a search result, a link or the page slider, the reader shows **"Back to page N"** (EPUB: chapter or %).
  - **While it shows, auto-save is paused:** continue point, furthest point and library % do not change.
  - **It goes away and auto-save resumes when:** the reader taps it (goes back; that place stays saved), reads on about 3 page turns where they landed, closes it with ×, or presses **Save progress**.
  - **Save progress always works** (D108) and hides the button.
  - Closing the book while it shows reopens at the old place.
- **Why:** peeking ahead or checking an earlier page must not count as "read up to here".

---

## D127 — Reader keyboard shortcuts

- **Status:** approved by human, 2026-12-27
- **Choice:** desktop keys in the reader, ignored while typing in a field: **H** highlight the selection (last used colour), **N** note on the selection, **B** bookmark this place, **/** search in the book, **?** open the shortcut list. Existing keys (arrows, page keys) stay. The list is also reachable from the Display panel, so it can be found without knowing `?`.

---

## D128 — Easier-to-read text options

- **Status:** approved by human, 2026-12-27 (extends D026)
- **Choice:** two more EPUB font choices, self-hosted, both open licence: **Atkinson Hyperlegible** ("Easy read") and **OpenDyslexic** ("Dyslexia friendly"). Plus a **text width** choice (narrow / medium / wide line length) where Margins does not already cover it. Line spacing already exists.

---

## D129 — Yearly reading goal

- **Status:** approved by human, 2026-12-27. The reading streak already exists (D109) and is unchanged.
- **Choice:** the reader may set one goal per calendar year: a number of **books** or **hours**. Home shows it with a progress bar: "9 of 24 books in 2027" and a gentle "on track" / "2 behind" line. No goal set → a small "Set a yearly goal" link. Can be changed or removed any time in Settings or from the card.
  - **Pace (owner, 2026-12-27):** "on track" counts from the day the goal was set, not from 1 January, so a goal set in July starts on track. Reading done earlier that year still counts, as a head start.
  - **A book counts** in the year its furthest point first reaches the end. Hours come from the reading time already recorded (app sessions and paper logs).
- **Data:** goal per user per year; the day a book was first finished. Scoped by `userId`.

---

## D130 — Search pages, link previews and structured data (settles the open SEO points in D104/D105)

- **Status:** approved by human, 2026-12-29 ("og image, seo, sitemaps, seo pages"; pages chosen from options).
- **Pages:** `/features` (everything the app does), `/epub-reader` and `/pdf-reader` (for people searching to read those files online), each with a short questions section. Facts only: limits, DRM and password refusals, internet needed. No prices, ratings or invented numbers. Shared signed-out header and footer; the footer links all three.
- **Not chosen:** a page comparing Readshelf with another product.
- **Public shelves `/u/*` stay noindex** and out of the sitemap (the D104/D105 open point is now closed: kept hidden).
- **Link previews:** every public page has a 1200×630 image drawn at build time in the house style (paper ground, ink-blue open book, ribbon, the page's own title); X uses the large card.
- **Structured data:** Organization, WebSite and WebApplication on the home page; WebPage + breadcrumb on the new pages, FAQPage where there are questions.

---

## Notes on older decisions (2026-12-25)

- D114 wins over D023 and D109 (an offline timer exists) and over D091 (editing or deleting a log may restore an earlier furthest place).
- Vercel Analytics is the one third-party measurement tool, an exception to D077.
- Linting uses Oxlint, not ESLint (D096). Aceternity UI (D079) was never used.

---

## Pending decisions (not locked)

Reader implementation authorization (2026-12-10, D105): the owner supplied `Downloads/reader.html`, requested its implementation, and then requested completion and corrections. Adopt its compact reader chrome, single auxiliary panel, restrained annotation rows, display controls, current/furthest progress footer, and mobile reader tools. Keep real PDF.js/epub.js rendering, existing API contracts and Read/Skim semantics. The reference's demo controls, invented book content, and simulated saves are excluded from production. Fit width/page is included in this approved reader slice. No commit or deployment requested.

| ID | Topic | When |
|---|---|---|
| P001 | Exact free-tier vendors for production DB, storage, jobs (dev = Neon Postgres + Neon Object Storage per D099/D100) | Deploy |
| P002 | Add SSE after polling sync works | After Phase 6 implement / polish |
| P007 | ~~Counsel-reviewed ToS / privacy~~ → **waived for this launch** (human 2026-12-08): ship product pages `/terms` `/privacy` `/report`; optional counsel later | Launch (waived) |
| P008 | ~~Exact debounce ms~~ → **3s**; localStorage safety net still open | Partial (2026-11-27) |
| P009 | EPUB highlight pointer format details (CFI vs offsets) + shared character-count rule for D084 | Implement |
| P013 | Automated email vendor for password reset / soft verify of password-only signups (D106 keeps SMTP off) | Deferred |
| P014 | ~~Exact idle timeout~~ → superseded by D109 (60s check-ins + visibility; no 30-minute cutoff) | Superseded 2026-12-19 |
| P015 | ~~Sync poll interval~~ → **15s** while app/reader open | Decided at implement (2026-11-28) |
| P016 | Exact webhook worker / queue vendor (V1 build: worker inside Express, D089) | Deploy |
| P017 | HMAC header names + timestamp skew window (e.g. 5 min) | Implement |
| P018 | Exact rate limit numbers (incl. per API key) + max webhooks per user + max API keys per user + delivery timeout seconds | Implement |
| P020 | Exact Expo reader libraries when mobile starts | Post-V1 mobile |
| P022 | Full account data export (JSON). Markdown/CSV export of highlights and notes is D124 | After V1 |

---

## Rejected directions (summary)

| Idea | Why rejected for now |
|---|---|
| Social follow + book clubs in V1 | Moderation and scope risk |
| Deep offline-first sync in V1 | Complexity; see D008/D053 — paper log ≠ app offline |
| Log reading as Wi‑Fi-down workaround copy | Wrong offline type; see D056 |
| Native apps in V1 | Premature while web V1 unfinished |
| Cross-user file deduplication | Looks like distribution; copyright risk |
| Public sharing of uploaded book files | Piracy/distribution risk |
| Unlimited public quotes from personal uploads | Copyright / abuse risk |
| Building entire app in one generation | Violates learning methodology |
| Progress save via button only | Users forget; lose place on close |
| Fake EPUB page numbers as sync source of truth | Breaks when font size changes |
| Literal debounce countdown as primary UX | Noisy/anxious; status labels + pending state enough |
| Tap-center as only reader control discovery | Easy to miss; FAB assist ball is clearer |
| OCR for scanned PDFs in V1 | Out of V1; page notes/bookmarks still work |
| Global-only reader settings (E1-B) | Too weak for mixed PDF+EPUB; see D026 |
| Per-book settings with no global defaults (E1-A) | Annoying on every new book; see D026 |
| Proxy whole-file upload through Next.js | Hits free serverless body limits; see D030 |
| User-entered totalPages | Enables fake completion; see D034 |
| Replace-file-on-same-book-id in V1 | Annotation/page-map corruption risk; see D032 |
| MOBI/CBZ in V1 | Scope creep; PDF+EPUB only |
| Password prompt / decrypt for locked files in V1 | Extra crypto UX + fights simple extraction; see D035 |
| Next.js Route Handlers as sole API | Rejected in favour of Express separation; see D036 |
| Full reading analytics suite in V1 | Scope bomb; see D047 |
| CRDT sync for V1 personal reader | Overkill; see D050 |
| Giant sync blob API | Hard to evolve; see D052 |
| WebSocket-required V1 sync | Extra ops; polling first; see D051 |
| Progress high-water-only (no go-back current) | Blocks Netflix-like re-read position; see D050 |
| Auto-save current on accidental scroll-back | Fat-finger sync; see D050 / D022 |
| Client clock as event ordering authority | Clock skew; see D046 |
| Progress event on every page turn | Webhook/storage spam; see D044 |
| Inline webhook HTTP in user request | Couples save to their uptime; see D057 |
| Webhooks with no HMAC/timestamp | Weak authenticity; see D058 |
| UI-only double-click protection | Backend must also guard; see D065 |
| Skip takedown process until launch week | Unsafe for public uploads; see D068 |
| Tauri/Electron desktop app in roadmap | Desktop = PWA only; see D071 |
| Parallel mobile build during web V1 | Focus split; see D069 |
| E2E-only or almost-no tests | Weak for sync/webhooks; see D074 |
| Extra error-tracking SaaS required in V1 | Keep tooling simple; see D077 |
| Dedicated staging always-on for early V1 | $0 friction; see D078 |
| Mandatory 2–3 functions-only coding steps | Superseded by D079 milestone coding |
| Cross-site session cookies between free-host domains | Safari blocks third-party cookies; see D080 |
| Hashing webhook secrets | Can't sign with a hash; see D081 |
| Timestamp-only sync cursor | Can miss late commits; see D082 |
| Client-computed EPUB totals | Server can't verify; see D084 |
| PDF range loading with short-lived URLs in V1 | Breaks mid-read; see D085 |
| Verify/reset links shown in the production UI | Anyone could verify any email or take over accounts; see D086 |
| All security hardening at the end | Features ship unprotected; see D090 |
| Paper log that always (or never) moves current back | Late logs rewind by accident / paper re-reads can't go back; see D091 |
| Auto-jumping the open reader to another device's position | Loses place mid-sentence; see D092 |
| Create-only bookmark labels | Delete + re-add to fix a typo; see D093 |
| Account deletion by email only | Weak for DPDP / app-store rules; see D094 |
| Showcase on by default, or all books listed when turned on | Private titles exposed without asking; see D095 |
| pnpm/Turborepo for a 2-app repo; project inside OneDrive | Extra tools / sync + lock problems; see D096 |
| Admin UI or hand-written SQL for takedowns in V1 | Overkill / unreviewed + unrecorded; see D097 |
| OAuth third-party apps in V1 | Big auth surface with no third-party apps yet; see D098 |
| JWT or unprefixed API keys; keys in URLs | No instant revoke / hard to spot leaks / leak via logs; see D098 |
| API keys with no scopes | A read-only dashboard key could delete books; see D098 |
| "Rotate" button with grace window for API keys | Several keys at once already give the overlap; see D098 |
| Docker / local MinIO on the developer PC | Human preference; cloud free tiers instead; see D099 |
