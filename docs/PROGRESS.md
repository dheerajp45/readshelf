# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** D110 private Analytics, heatmap repairs, and Settings grouping implemented on `polish/home-analytics` (not committed/deployed unless asked).
- **Status:** D109 merged through PR #18 and its repair through PR #19. D110 adds `/analytics`, repairs the shared heatmap, and groups timezone settings under Analytics. Migration unchanged.
- **Blocked:** Deployment still needs owner accounts/secrets.
- **Last updated:** 2026-12-20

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

1. Review the D110 changes on `polish/home-analytics`; no commit, merge, or deployment authorized.
2. Complete signed-in live checks with real books: Home, Analytics, slow real-book opens, and public activity opt-in/out.
3. Run `apps/api/tests/database-integration.test.ts` when an isolated `TEST_DATABASE_URL` with migrations is available.
4. Physical Escape in native fullscreen and real touch device remain open from earlier reader work.
5. Discuss the broader visual redesign separately.

## Do not do yet

- Catalog / API keys / production deploy unless asked
- Forced dependency majors (`epubjs`, `prisma`, `happy-dom`) for remaining audit findings
- Apply `db:deploy` against a separate production host until that deploy is requested

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
