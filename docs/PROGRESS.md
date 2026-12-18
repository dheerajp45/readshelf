# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** UI/UX redesign implementation underway: shared foundation, open-book auth spread, reader reference, landing/404 alignment, Library reference, Settings reference, and Public showcase reference implemented and verified. Earlier beta deployment prep remains a separate track.
- **Status:** Milestones 1–7 approved; P007 waived for launch (human 2026-12-08)
- **Blocked:** Deployment needs the owner's accounts, domain/host URLs and secrets (never in chat or git)
- **Last updated:** 2026-12-17

## Completed

- [x] Phases 1–12 design
- [x] Milestone 1–7 coding (all approved)
- [x] Final pass legal pages + security checklist (written 2026-12-08; no counsel gate)
- [x] Google-only auth (D103) implementation + automated verification; PR opened (no merge/deploy)
- [x] Dual sign-in + Settings linking (D106): email/password + Google, set/change password, Connect Google; automated verification green
- [x] Reader fullscreen and one/two-page views for EPUB and PDF (D107) merged. Follow-up fixes cover fullscreen chapter interactions, layout stability, spread targets and zoomed PDF progress.
- [x] Reader mobile chrome density (2026-12-17): slim mobile top bar, one compact bottom strip with Scroll/Pages + 1/2 pages + Fullscreen + progress, floating tools FAB, selection toolbar raised clear of the footer, duplicate Display layout groups removed.
- [x] Save progress sets furthest (D108, 2026-12-17): explicit Save moves continue point and furthest/library % to the saved place; auto-save keeps D050/D102 rules.

## Design context handoff — 2026-12-10

- Impeccable initialization completed for `apps/web`: `PRODUCT.md` captures confirmed product context, and `.impeccable/live/config.json` targets the existing Next.js root layout.
- D104 records the owner's reference palette (orange `#F0944F`, near-black `#0D0D0D`, light gray `#EFF0F3`), responsive coverage, and equal reading/studying priority. The palette supersedes the earlier blue proposal.
- Reader brief confirmed: on-demand persistent study panel on wide screens; scroll-first mobile with page option. The owner then requested a full design handoff emphasizing book-style authentication and reading/cross-device messaging.
- `DESIGN_PLAN.md` now defines the page-by-page plan and acceptance checks; `design/mockups.html` and `design/previews/` provide proposed review visuals. The original mockups preceded implementation; see the current auth implementation entry in STATUS.md. Detailed public SEO routes and settings route splits remain proposed.
- Settings reference implemented on `/settings` (2026-12-10): sectioned Account/Reading/Appearance/Devices/Integrations/Danger zone layout, real reading defaults saved to the existing API and consumed by the reader (global plus per-book override), saved app theme, real devices/webhooks, and the existing deletion safeguards. See STATUS.md for checks and limitations.
- Deployment work below remains a separate track; initialization does not authorize a deploy.

## Final pass — modules

| # | Module | Status |
|---|---|---|
| F1 | Legal pages (`/terms`, `/privacy`, `/report` + LEGAL.md) | 🟡 written — launch copy, no lawyer stage |
| F2 | Overall security review (SECURITY.md checklist) | 🟡 written |

## Next exact step

1. Review D107 and the 2026-12-17 mobile chrome-density pass with a physical Escape key in native fullscreen and a real touch device (FAB, selection toolbar and bottom strip). Chromium automation covers the browser exit event and the in-app fallback shortcut.
2. Review D106 in the browser when convenient (live Google consent still needs a human pass).
3. Keep deployment separate.

## Deployment track — resume only when requested

1. Deploy the free beta using DEPLOYMENT.md: owner creates the Render Blueprint from `render.yaml`, the Vercel
   project for `apps/web`, the R2 bucket, and enters secrets in each dashboard. Then run `db:deploy` once against
   the deployed database and add the deployed origin/callback in the Google console.
2. Sign in with a real Google account in the browser to confirm the consent round trip.
3. Review legal pages and set `NEXT_PUBLIC_ABUSE_EMAIL` before public use.
4. Watch the free-tier limits (Render instance hours, Neon CU-hours/egress) and upgrade only the piece that bites.
   Real user traffic still needs hosting, a published (not "Testing") Google app, and the abuse email set.

## Do not do yet

- Catalog / API keys / production deploy unless asked
- Merge or deploy the auth PR unless asked

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
