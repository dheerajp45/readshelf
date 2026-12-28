# Readshelf

Readshelf is a personal library and reader for your own PDF and EPUB books. It saves your place, highlights, notes and reading time across devices, and you can share an optional public shelf.

**Status:** live beta. Decisions D001–D129 are in [docs/DECISIONS.md](docs/DECISIONS.md). For the current step, see [docs/PROGRESS.md](docs/PROGRESS.md). For what's built and checked, see [docs/STATUS.md](docs/STATUS.md).

## Features

**Library and reading**
- Upload PDF and EPUB books and read them in the browser, on a phone or a computer.
- Your place saves on its own (current page and furthest page) and syncs across devices.
- **Back to page N** appears after a jump or a search, so you can return to where you were. Auto-save waits while it shows.
- Phone reader with one tools sheet, pinch zoom, and a clear Contents list.
- Reading themes, margins, and easy-read fonts: Easy read and Dyslexia friendly.
- Keyboard shortcuts: `H` highlight, `N` note, `B` bookmark, `/` search, `?` all shortcuts.

**Highlights and notes**
- Highlights in several colours, bookmarks and notes.
- **Today's highlights** on Home: 5 of your past highlights each day. Keep, discard, favourite, or open one in the book.
- **Highlights page:** every highlight in one place. Search it, or filter by colour, book or favourites.
- **Export** highlights and notes as Markdown (for Obsidian or Notion) or CSV.

**Activity**
- Reading time, streaks and a log for books you read on paper.
- **Yearly goal** in books or hours. "On track" counts from the day you set it.

**Sharing and more**
- Optional public shelf at `/u/username` (books and progress only). Needs a confirmed email.
- Webhooks to your own HTTPS address.
- Installable as an app (PWA). Book files are not stored offline.

**Not yet:** forgot password and emails, a free book catalogue, personal API keys, native phone apps.

## Tech

| Part | Stack | Hosted on |
|---|---|---|
| Web (`apps/web`) | Next.js 16, React 19, Tailwind v4, shadcn/ui, pdf.js, epub.js | Vercel |
| API (`apps/api`) | Express 5, Better Auth, Prisma 7 | Render |
| Database | Postgres | Neon |
| Book files | S3-compatible bucket | Neon Object Storage or Cloudflare R2 |

The browser only calls `/api/*` on the web site; Next.js forwards those calls to Express (D080). The REST API is under `/api/v1` ([docs/API.md](docs/API.md)).

## Run it on your computer

You need Node 24 (see `.nvmrc`), the Neon CLI (`npm i -g neon`), and a Neon project with Postgres and Object Storage (see `neon.ts`).

1. `npm install` at the repo root.
2. `neon login`, then `neon deploy`. This writes the database and storage settings into the repo-root `.env.local`.
3. Copy `apps/api/.env.example` to `apps/api/.env`. Set `BETTER_AUTH_SECRET`, `S3_BUCKET=books` and `S3_FORCE_PATH_STYLE=true`.
4. Copy `apps/web/.env.example` to `apps/web/.env.local`. `NEXT_PUBLIC_ABUSE_EMAIL` for `/report` is optional.
5. `npm run db:deploy -w api` creates the tables. `npm run storage:cors -w api` lets the browser upload to the bucket.
6. `npm run dev` starts the API on http://localhost:4000 and the web app on http://localhost:3000.

**Sign-in:** email and password works with no extra setup, and no email server is needed. For Google sign-in, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

> Use your own Neon `dev` branch on your computer, never the live database. Real `.env` files are never committed.

## Checks

```bash
npm run typecheck
npm run lint
npm test               # API and web unit tests
npm run test:e2e       # Playwright browser tests (apps/web/e2e)
```

The API database tests run only when `TEST_DATABASE_URL` points at a separate, throwaway database. They never use the one in `.env`.

After changing `apps/api/prisma/schema.prisma`, run `npm run db:generate -w api` and add a migration with `npm run db:migrate -w api`.

## Deploying

Merging to `main` deploys both parts:
- **Render** builds the API and runs the database migrations (`db:deploy`) before starting the new version. If a migration fails, the old version keeps running.
- **Vercel** builds the web app. Each pull request also gets a preview link.

`PROXY_SHARED_SECRET` must be the same on Render and Vercel. Full steps: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Admin scripts in `apps/api`: `admin:remove-book`, `admin:disable-user`, `admin:enable-user`.

## Docs

Read these before changing the project (people and AI agents alike):

1. [docs/RULES.md](docs/RULES.md): how we work
2. [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md): vision and scope
3. [docs/DECISIONS.md](docs/DECISIONS.md): locked decisions
4. [docs/PROGRESS.md](docs/PROGRESS.md): current status and next step
5. [docs/STATUS.md](docs/STATUS.md): what's built, checked and installed
6. [docs/SECURITY.md](docs/SECURITY.md): security baseline
7. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): hosting, Google setup, free beta stack
8. [docs/LEGAL.md](docs/LEGAL.md): terms, privacy, report page
9. [AGENTS.md](AGENTS.md): guide for AI agents

More in `docs/`: API, database, flows, sync, webhooks, offline.

Open-source credits: [CREDITS.md](CREDITS.md).

## Your books

Only upload files you have the right to keep. Books you upload are private to your account. Terms, privacy and reports: `/terms`, `/privacy`, `/report`.
