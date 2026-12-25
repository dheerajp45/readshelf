# Project Overview

**Product name:** Readshelf (locked D101)

## Product vision

Readshelf is a personal ebook library and high-craft PDF/EPUB web reader that:

- Lets users upload, organize, and read their own books
- Tracks reading activity (progress, highlights, bookmarks, notes, sessions)
- Syncs reliably across devices with conflict handling
- Connects to external tools through a public developer API and webhooks
- Offers a public catalog of free/public-domain books and an optional public showcase

Working names used in discussion: personal book library / reading platform.

## Problems we solve

1. Clunky browser UX for reading PDFs and EPUBs
2. Annotations (highlights, bookmarks, notes) trapped on one device or app
3. Weak tracking of reading progress and reading sessions
4. No open way for other apps to react to reading activity (API + webhooks)

## Target users

Everyone in V1, with progressive disclosure:

- Individual readers — library + reader + sync
- Students / researchers — annotations and notes
- Developers / integrators — API keys and webhooks in a dedicated Integrations area

Casual readers should not trip over developer settings. Developer tools live behind an Integrations / Developer settings section.

## Primary platform (V1)

- Responsive web application
- Basic installable PWA shell
- Shared backend designed so Android and iOS clients (Expo) can be added later

Native Android, iOS apps are **out of V1** (Expo later). **Desktop native apps are not planned** — desktop uses web/PWA (D071).

## V1 scope (in)

- Public signup and authentication
- Personal library: upload PDF/EPUB, metadata, organize, delete
- Secure private file storage (owner-only access)
- PDF reader: page navigation, zoom, fit width/page, text selection, highlights, bookmarks, notes, progress; optional dark rendering with documented limits
- EPUB reader: chapters, font family/size, line spacing, margins, light/dark/sepia, selection, highlights, bookmarks, notes, reflowable reading, progress
- Reading activity: progress, highlights, bookmarks, notes, reading sessions
- Every completable book has a known total page/location count **extracted from the file** (users cannot invent totals)
- Manual offline reading log for **paper / real-life** reading (not Wi‑Fi-down in-app): **page required**; minutes, date, and short note **optional**
- Multi-device sync with conflict resolution (online hybrid sync; not deep offline-first yet)
- Public developer API (UI-independent)
- Webhook platform (subscriptions, auth, signing, retries, delivery history)
- Catalog of free / public-domain sample books (sourced by the project owner)
- Public showcase (profile with books/progress; off by default, books opt-in one by one — D095; highlights per rules in DECISIONS.md)
- Terms of Service, upload acknowledgement, takedown process, repeat-infringer handling, quotas/size limits
- Self-serve account deletion (D094)
- Responsive web + basic PWA installability

## Explicitly out of V1

- Android / iOS / desktop native apps
- Deep offline-first browser sync (Service Worker file cache + queued sync engine) — later phase
- Social features: following users, book clubs
- OCR, TTS, AI summaries
- Marketplace / paid catalog / DRM store
- Data export file (later, P022 — the public API covers technical users meanwhile)
- Admin pages for moderation (owner scripts instead, D097)

## Non-functional baselines (all mandatory)

- Security of private books and user data
- Reliability of saved progress and annotations
- Reader performance (including large PDFs within agreed size limits)
- Sync correctness
- API and webhook delivery reliability
- Clear path to a usable product through milestones (not one giant unreviewed dump)

## Budget and constraints

- **Budget:** $0 — prefer free-tier and local-dev-friendly services
- **Team:** solo
- **Primary launch country:** India (LinkedIn may attract international users)
- **Repo:** public GitHub
- **Deadline:** none — quality and learning first
- **Docs:** committed in `docs/` so any agent or clone keeps product context

## Copyright posture (product rules)

- Private by default — only the owner accesses uploaded files
- No public direct file links (short-lived signed URLs after ownership check)
- No sharing of book files
- No cross-user file deduplication
- No discovery/search of other users’ uploads
- ToS + upload acknowledgement required
- Takedown / complaint process required
- Repeat valid complaints → account disable
- Storage quotas and per-file size limits
- Showcase must not turn personal libraries into a piracy/distribution surface

Legal text and India-facing intermediary details are finalized in later security/launch work. Exact lawyer review is recommended before a large public launch.

## Core product loop

1. User signs up / logs in
2. Uploads PDF/EPUB (or opens a catalog book)
3. Reads with format-appropriate controls
4. Activities persist (progress, annotations, sessions)
5. Sync across registered devices
6. Optional: public showcase; external apps via API/webhooks

## Success for V1

A user can manage a personal library, read PDF and EPUB well, annotate and track progress (including manual offline page logs), sync across devices without corrupt duplicates, expose activity to external tools, and optionally showcase reading — all on a $0-friendly web stack — while the developer can explain architecture and decisions to a senior engineer.

## Backend shape (Phase 4)

- **Frontend:** Next.js (UI + SSR)
- **Backend:** Node.js + Express REST API (separate from Next)
- **DB:** PostgreSQL + Prisma; **UUID** ids
- **Auth:** Email/password and Google through Better Auth (D106, which amends D103); a confirmed email is needed for a public page, not for uploads (D117); password reset and SMTP remain off
- **Web ↔ API:** browser calls `/api` on the web app's origin; Next.js forwards to Express so the session cookie stays first-party (D080)
- Details: `DECISIONS.md` D036–D038
