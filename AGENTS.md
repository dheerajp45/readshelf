# Agent guide — Readshelf (`book-reading` repo)

Read this first. Then follow `docs/RULES.md` → "Agent startup protocol".

## Where things are

| Path | What |
|---|---|
| `docs/` | Source of truth: decisions (D001–D122), API, database, flows, progress. **Read before coding.** |
| `docs/PROGRESS.md` | Current step and the exact next step — obey it |
| `docs/DESIGN_PLAN.md` | UI/UX redesign handoff: approved requirements, proposed visuals, auth book spread, reader behavior, responsive rules, and implementation slices |
| `docs/STATUS.md` | What's built, checked and open, installed tools, Neon setup, env file names — **update it after every change; keep it short, old notes go to `docs/STATUS_HISTORY.md`** |
| `neon.ts`, `.neon` | Neon infrastructure as code (Postgres + private bucket `books`); `.neon` = linked org/project/branch (gitignored) |
| `apps/api` | Express 5 + Better Auth + Prisma 7 (Neon Postgres) + S3-compatible storage |
| `apps/web` | Next.js 16 App Router + Tailwind v4 + shadcn/ui |
| `.claude/skills/ui-design` | House UI rules — load before any UI work |
| `CREDITS.md` | Every open-source library/component we use — keep it updated |

## Rules that bite

- Don't invent product scope. If something isn't in `docs/DECISIONS.md`, ask the human.
- Every query on user data is scoped by `userId` (anti-IDOR).
- Errors use `{ "error": { "code", "message" } }` (D037).
- Browser calls only `/api/*` on the web origin; Next.js rewrites to Express (D080). REST lives under `/api/v1` (D098).
- Secrets live only in `.env` files (gitignored). Agents never handle the human's passwords, connection strings, or SMTP app password.
- Commit only when the human asks.
- Next.js 16 differs from older versions: read `apps/web/AGENTS.md` and the docs in `node_modules/next/dist/docs/` before writing Next code.
- Prisma 7: generated client lives in `apps/api/src/generated/prisma` (import from `./generated/prisma/client.js`); CLI config is `apps/api/prisma.config.ts`.

## Commands

```bash
npm install                 # once, at the repo root
npm run dev                 # api :4000 + web :3000
npm run typecheck && npm run lint && npm test
npm run db:migrate -w api   # apply schema changes to the Neon dev branch
```
