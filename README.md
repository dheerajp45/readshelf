# Readshelf

A personal ebook library and PDF/EPUB reader for the web. Upload your own books, read them in the browser, save highlights, bookmarks and notes, track reading time and goals, and pick up where you left off on any device.

Live (beta) at **[readshelf-sooty.vercel.app](https://readshelf-sooty.vercel.app)**.

## Highlights

- **TypeScript monorepo** with a Next.js 16 web app and a separate Express 5 REST API, PostgreSQL through Prisma 7, and S3-compatible object storage (Neon).
- **PDF reader** built on `pdfjs-dist` (canvas rendering, text layer, thumbnails, zoom, gestures) and an **EPUB reader** built on `epubjs`, both with highlights, bookmarks and notes.
- **Safe rendering of untrusted EPUB files**: every chapter is rebuilt from an allowlist and mounted inside a frame with a strict Content Security Policy, so nothing in a book can run scripts, navigate or load remote content.
- **Direct-to-storage uploads** with presigned URLs. Files are checked by magic bytes and parsed in a **worker thread**, so a huge or hostile file can't block or crash the API.
- **Cross-device sync** with a per-user change counter and cursor-based pull, plus conflict rules that keep reading progress from moving backwards by accident.
- **Webhooks** with HMAC-SHA256 signed payloads, a transactional outbox, leased delivery, retries with backoff, secret rotation, encrypted secrets (AES-256-GCM) and an SSRF guard.
- **Idempotency keys** on every write, so retried requests never create duplicates.
- **Reading activity**: server-timed reading sessions, a calendar heatmap, a yearly reading goal with pace tracking, a daily highlight review and private analytics.
- **Export** of highlights, notes and bookmarks to Markdown or CSV, for one book or the whole library.
- Tested with Vitest unit and database integration tests and Playwright end-to-end tests, run in GitHub Actions CI.

## Features

### Library
- Upload PDF and EPUB books (up to 50 MB each, 250 MB per account) to a private library.
- Title, author, page count and cover are read from the file. Covers can be replaced.
- Edit book details, delete books, and download the original file.

### Reading
- **PDF:** page navigation, zoom, fit to width or page, text selection, thumbnail grid, an optional dark rendering mode, and touch gestures.
- **EPUB:** chapters and table of contents, font family and size, line spacing, margins, and light, dark and sepia themes.
- Highlights in four colours, bookmarks and notes, with an annotations panel and undo.
- **Read** and **Skim** modes: Skim lets you look around without moving your saved place.
- A "return to where you were" button after jumping to another part of the book.
- Keyboard shortcuts with an in-app shortcut list.
- Progress is saved automatically and can be saved explicitly. A book's length always comes from the file.

### Sync across devices
- Progress, highlights, bookmarks, notes and reading settings sync across browsers.
- While a book is open, the reader polls for changes. If another device moved further, a notice offers to jump there.
- Unsaved places are kept in `localStorage` and sent again when the connection comes back.

### Reading activity and goals
- Reading sessions are timed by the server with check-ins every 60 seconds while the tab is visible.
- Home page with a reading heatmap, recent activity and the books in progress.
- Yearly goal in books or hours, with "on track / behind" pace from the day the goal was set.
- Daily highlight review: a few highlights each day, picked with weighted random sampling so recently shown ones rest, with a "less from this book" option.
- Highlights page with search across passages and notes.
- Analytics page with book progress and reading time.
- Log reading from a paper copy: enter the page reached, with optional minutes, date and note, or use the offline reading timer.

### Sharing and integrations
- Optional public shelf at `/u/username` showing chosen books and progress, with an optional public reading heatmap. Highlights stay private.
- Webhooks to your own HTTPS endpoints for `progress.updated`, `session.started`, `session.ended`, and `created` / `updated` / `deleted` events for highlights, bookmarks and notes. Includes test sends, delivery history and secret rotation.

### Account
- Google sign-in (Better Auth), with an optional password to also sign in with email. Signed-in browsers are listed in Settings and can be signed out.
- Settings sections: account, reading, analytics, appearance, export, signed-in browsers, integrations and account deletion, with search.
- Self-serve account deletion that removes the account's files from storage.
- Installable PWA, light and dark themes, and terms, privacy and report pages.

### Public pages and SEO
- Landing page plus `/features`, `/epub-reader` and `/pdf-reader`, with questions sections.
- A 1200×630 link-preview image for every public page, drawn at build time with `next/og`.
- JSON-LD structured data (Organization, WebSite, WebApplication, breadcrumbs, FAQ), canonical links, `sitemap.xml` and `robots.txt`. Signed-in pages, the reader and public shelves are kept out of search.

## How it works

### Architecture
- `apps/web` (Next.js) serves the UI and forwards every `/api/*` request to the API with a rewrite, so the browser talks to one origin.
- `apps/api` (Express) serves Better Auth at `/api/auth/*`, the REST API at `/api/v1/*`, and `/health`.
- PostgreSQL holds all data, accessed with Prisma. Book files and covers live in an S3-compatible bucket.
- The web app is deployed on Vercel and the API on Render (`render.yaml`). A shared secret lets the API trust client IPs only when they come through the web proxy.

### Uploading a book
1. The browser asks the API for a presigned upload URL. The API checks the file type, size and the account's quota and records a pending upload.
2. The browser uploads the file straight to the bucket, so large files never pass through the API.
3. On finalize, the API copies the file to a new private key, checks its magic bytes and parses it in a worker thread (one file at a time, a fresh thread per file) to read the title, author, page count or chapter lengths, and the cover.
4. The book is saved. Pending uploads that are never finished expire and are cleaned up.

### Reading progress
- Each book has a **current position** (where it opens) and a **furthest position** (which drives the library percentage).
- Auto-save only moves the current position forward. An explicit Save or a table-of-contents jump can move it back. The furthest position only ever goes up.
- The client save queue sends one request at a time, keeps the newest place, never drops an explicit Save for a later auto-save, and retries only on network or server errors.

### Sync
- Every synced write bumps a per-user `syncCounter` inside the same transaction and stamps the row with it.
- Devices pull `GET /api/v1/sync?since=<cursor>` and get changed rows (including deletions) in pages, oldest first.

### Webhooks
1. An activity event is written together with an outbox row for each matching endpoint.
2. An in-process worker claims due rows with a lease (one conditional UPDATE), so only one sender delivers each row. Users with fewer deliveries in flight go first.
3. Each delivery is signed with `X-Readshelf-Signature: sha256=...` over `timestamp.body`. After a secret rotation, the old secret's signature is sent too for 24 hours.
4. The URL must be HTTPS on port 443. The host is resolved once, every address must be public, and the request connects only to those addresses with no redirects.
5. Failures retry with backoff. An endpoint that keeps failing for a day is switched off.

### Background jobs
Running inside the API process:
- Webhook outbox delivery.
- Cleanup of expired pending uploads, retries of failed storage deletes (including a second sweep after account deletion), and purging of old activity and webhook history.

## Tech stack

| Layer | Technology |
| --- | --- |
| Web | Next.js 16, React 19, TypeScript, TanStack Query, Tailwind CSS 4, shadcn/ui, Radix UI, next-themes, Sonner |
| Readers | pdfjs-dist, epubjs |
| API | Node.js 24, Express 5, Zod, Helmet, express-rate-limit |
| Auth | Better Auth (Google, optional email and password, encrypted OAuth tokens) |
| Database | PostgreSQL (Neon), Prisma 7 |
| Storage | S3-compatible object storage (Neon), AWS SDK v3 with presigned URLs |
| Book parsing | pdfjs-dist, fast-xml-parser, Node worker threads |
| Testing | Vitest, Playwright, happy-dom |
| Tooling | npm workspaces, oxlint, Prettier, GitHub Actions |
| Hosting | Vercel (web), Render (API), Neon (database and storage) |

## Project structure

```
apps/
  api/
    prisma/                 # Schema and migrations
    src/
      app.ts                # Express app and route mounting
      auth.ts               # Better Auth config
      routes/               # books, progress, sessions, annotations, highlights, sync,
                            # devices, webhooks, showcase, reading goal, export, settings, account
      services/             # Progress rules, sync, uploads, book extraction, webhooks,
                            # SSRF guard, reading sessions, goal, daily review, export, limits
      middleware/           # Session, device, idempotency, rate limits, request guards
      jobs/                 # Webhook worker and cleanup
  web/
    src/
      app/                  # Landing, library, home, highlights, analytics, settings,
                            # reader (/read/[id]), public shelf (/u/[username]), legal pages
      components/reader/    # PDF and EPUB readers, toolbars, panels, save queue
      components/           # Library, home, goal, export, settings, showcase, UI
      hooks/                # Progress saver, reading session, sync poll, annotations
      lib/                  # API client, queries, formatting, preferences
    e2e/                    # Playwright tests
docs/                       # Product, API, sync, webhooks, security and deployment docs
render.yaml                 # API service on Render
neon.ts                     # Neon database and storage config
```

**Sharing and more**
- Optional public shelf at `/u/username` (books and progress only). Needs a confirmed email.
- Webhooks to your own HTTPS address.
- Installable as an app (PWA). Book files are not stored offline.

Requirements: Node.js 24 (see `.nvmrc`), the Neon CLI (`npm i -g neon`) and a Neon project with Postgres and Object Storage.

1. `npm install` in the repo root.
2. `neon login`, then `neon deploy` to pull the database and storage settings into `.env.local`.
3. Copy `apps/api/.env.example` to `apps/api/.env` and set `BETTER_AUTH_SECRET`, `S3_BUCKET=books` and `S3_FORCE_PATH_STYLE=true`.
4. Copy `apps/web/.env.example` to `apps/web/.env.local`.
5. `npm run db:deploy -w api` to create the tables, and `npm run storage:cors -w api` so the browser can upload to the bucket.
6. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for sign-in.
7. `npm run dev`: API on http://localhost:4000, web on http://localhost:3000.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the API and web app together |
| `npm run build` | Build the API and the web app |
| `npm run typecheck` | Type-check every workspace |
| `npm run lint` | Lint with oxlint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Playwright end-to-end tests |
| `npm run format` | Format with Prettier |

CI runs typecheck, lint and unit tests, a production build, database tests that apply every migration from zero, and a Playwright smoke test.

## Content

Users may only upload files they have the right to store. Uploaded books are private to the account owner. See `/terms`, `/privacy` and `/report`. Open-source credits are in [CREDITS.md](CREDITS.md).
