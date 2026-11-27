# Implementation guide

**Do not start coding until the human explicitly says to start implementing** after Phase 12 approval.

Follow RULES.md: milestone-sized code OK; human learns by reading; explain after each milestone. Skills/UI kits: **SKILLS.md**.

## Tech lock (V1)

| Piece | Choice |
|---|---|
| Web | Next.js + TypeScript + Tailwind + shadcn/ui |
| UI kit | **shadcn/ui** (app chrome); **Aceternity UI** (selective marketing polish) |
| API | Express 5 + Node + TypeScript (D096) |
| Repo | npm workspaces monorepo (`apps/web`, `apps/api`) (D096) |
| Node | Newest LTS supported by Vercel + API host; pinned in `.nvmrc` + `engines` (D096) |
| ORM/DB | Prisma + PostgreSQL |
| Dev services | No Docker (D099): **Neon** free Postgres (dev branch + test branch); cloud S3-compatible dev bucket from step 1b; CI uses a temporary Postgres on GitHub's machines |
| Web ↔ API | Browser → `/api` on web origin → Next.js rewrite → Express (D080); REST under `/v1` (D098) |
| Public API auth | Personal API keys, bearer header, SHA-256 hashed, read / read-write (D098) |
| Auth | Better Auth (console links in local dev) |
| Email | Nodemailer → dedicated project Gmail SMTP in prod until a domain exists (D086) |
| Readers | PDF.js + epub.js |
| Storage | S3-compatible cloud bucket in dev and prod (vendor at step 1b / P001; D099) |
| Tests | Pyramid (D074): Vitest (unit + integration), Playwright (few E2E) (D096) |
| Lint/format | ESLint + Prettier (D096) |
| Logs | Simple structured stdout |

## Milestone order (D013)

Coding steps below follow the 7 approved milestones in D013 / ROADMAP.md. Step 0 (scaffold) and the final pass are extra setup/review steps, not separate milestones. Security protections ship inside the step that creates the risk (D090).

| Step | D013 milestone | What |
|---|---|---|
| 0 | — (setup) | **Scaffold** (D096): project already moved out of OneDrive; `git init`; npm workspaces `apps/web` + `apps/api`; `.nvmrc`; `.env.example`; Prisma → Neon dev database (D099); Next.js `/api` rewrite → Express 5; Tailwind/shadcn baseline; health; ESLint + Prettier; Vitest + Playwright wired; CI stub |
| 1a | 1 | **Auth** — Better Auth, soft verify gate, email via console (dev) / Gmail SMTP (prod); login/signup rate limits; disabled accounts refused at sign-in (D097) |
| 1b | 1 | **Library + upload/delete** — pick the storage bucket vendor first (P001, D099; human creates the bucket + keys); PendingUpload + presign, finalize, extract totals (EPUB char counts, D084), quotas, cleanup job; presign rate limits; button disable; **delete account** (D094); **owner moderation scripts** + `ModerationAction` (D097) |
| 2 | 2 | **Readers** — `/read/[id]`, PDF (whole-file download, D085) + EPUB UX, FAB, restore progress |
| 3 | 3 | **Annotations + progress + sessions + paper log** — IdempotencyRecord (D087), save status, D050/D083 rules; paper-log "move back" checkbox (D091); editable bookmark labels (D093); mutation rate limits; double-submit UI |
| 4 | 4 | **Devices + sync poll** — change-counter cursor (D082); open-reader banner for another device's position (D092) |
| 5a | 5 | **Webhooks** — outbox worker inside Express (D089), encrypted secrets (D081), HMAC, deliveries, test button; SSRF at send time, timeouts, max endpoints |
| 5b | 5 | **Public API keys** (D098) — `ApiKey` table, create/list/revoke UI in Integrations, bearer auth middleware (hash lookup, level + session-only checks, expiry/revoke/disabled), key recorded as event source; per-key + per-user rate limits, max keys |
| 6 | 6 | **Catalog + showcase** — showcase off by default, per-book opt-in (D095); profile address + covers decided here (+ light Aceternity if useful) |
| 7 | 7 | **PWA install shell** |
| — | final pass | **Legal pages outline + overall security review** — protections themselves ship in each step above (D090) |

Agents may implement a **full milestone** in one go when asked; then explain for human study. Still don’t invent the next milestones unprompted.

## First coding step (when allowed)

**Before step 0 (human):**
- Move the project folder out of OneDrive to a path without spaces (e.g. `C:\dev\book-reading`) and open the session there (D096)
- Install Node.js LTS if not installed
- Create a free **Neon** account + project (nearest region) with a `dev` and a `test` branch; keep the two connection strings ready to paste into `.env` yourself (D099). No Docker needed

When human says **start implementing**:

1. `git init` (no commit until the human asks); npm workspaces + `.nvmrc`  
2. `.env.example` with variable names only; human pastes Neon connection strings into `.env`  
3. Scaffold `apps/api` (Express 5 + Prisma → Neon) + `apps/web` (Next.js) with `/health` wired through the `/api` rewrite  
4. Add Tailwind + shadcn baseline on web; ESLint + Prettier; Vitest + Playwright; CI stub with a temporary Postgres on GitHub's machines  
5. Explain structure; human reads and asks questions 

## Definition of done (per feature)

- Matches DECISIONS  
- Loading/error/empty states  
- Basic test where meaningful  
- PROGRESS.md updated  
- Explained to human in chat  
