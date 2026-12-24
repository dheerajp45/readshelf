# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** Round 5 UI (D111) plus the owner feedback pass on `feat/round5-ui`. That pass covers D112 custom covers, D113 (Home/Analytics split and one section-scoped search), the paper-log fix, PDF page thumbnails and routed mobile Settings. Not committed, merged or deployed.
- **Status:** typecheck, lint, build, API tests (149 passed, 10 skipped), web tests (122) and Playwright (72/72, production build) pass. Migration `20261224000000_d112_cover_byte_size` is written but not applied.
- **Blocked:** Deployment still needs owner accounts/secrets.
- **Last updated:** 2026-12-24

## Completed

- [x] Phases 1–12 design
- [x] Milestone 1–7 coding (all approved)
- [x] Final pass legal pages + security checklist (written 2026-12-08; no counsel gate)
- [x] Google-only auth (D103) implementation + automated verification; PR opened (no merge/deploy)
- [x] Dual sign-in + Settings linking (D106): email/password + Google, set/change password, Connect Google; automated verification green
- [x] Reader fullscreen and one/two-page views for EPUB and PDF (D107) merged. Follow-up fixes cover fullscreen chapter interactions, layout stability, spread targets and zoomed PDF progress.
- [x] Reader mobile chrome density (2026-12-17): slim mobile top bar, one compact bottom strip with Scroll/Pages + 1/2 pages + Fullscreen + progress, floating tools FAB, selection toolbar raised clear of the footer, duplicate Display layout groups removed.
- [x] Save progress sets furthest (D108, 2026-12-17): explicit Save moves continue point and furthest/library % to the saved place; auto-save keeps D050/D102 rules.
- [x] D109 core quality + reading activity (2026-12-19): Google signup consent dialog; reader page-shaped loading skeleton; 60s checkpoint sessions (no 30-minute cutoff); `/home` dashboard; activity settings + public activity opt-in. Compatible `npm audit fix` applied (11 → 6 remaining advisories need majors).

## Next exact step

1. Owner runs `npm run db:migrate -w api` (adds `Book.coverByteSize`). Until then the API's book and `/me` queries fail.
2. Owner reviews `feat/round5-ui` locally with real books: cover upload/change/remove against real storage, Log paper reading (past date, move back), Home vs Analytics, top-bar search on Library and Settings, PDF Pages tab, mobile Settings screens, light/dark/Night. No commit, merge, or deployment authorized.
3. Later, at deploy: set `NEXT_PUBLIC_APP_URL` to the real origin (canonical, sitemap, robots).
4. Still open: `database-integration.test.ts` with an isolated `TEST_DATABASE_URL`; physical Escape in native fullscreen; real touch device.

## Do not do yet

- Catalog / API keys / production deploy unless asked
- Forced dependency majors (`epubjs`, `prisma`, `happy-dom`) for remaining audit findings
- Apply `db:deploy` against a separate production host until that deploy is requested

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
