# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** Google-only auth (D103) verified. PR #8 merged. Beta deployment prep: free stack chosen (Neon Postgres + Cloudflare R2 files + Render Free API + Vercel web).
- **Status:** Milestones 1–7 approved; P007 waived for launch (human 2026-12-08)
- **Blocked:** Deployment needs the owner's accounts, domain/host URLs and secrets (never in chat or git)
- **Last updated:** 2026-12-09

## Completed

- [x] Phases 1–12 design
- [x] Milestone 1–7 coding (all approved)
- [x] Final pass legal pages + security checklist (written 2026-12-08; no counsel gate)
- [x] Google-only auth (D103) implementation + automated verification; PR opened (no merge/deploy)

## Final pass — modules

| # | Module | Status |
|---|---|---|
| F1 | Legal pages (`/terms`, `/privacy`, `/report` + LEGAL.md) | 🟡 written — launch copy, no lawyer stage |
| F2 | Overall security review (SECURITY.md checklist) | 🟡 written |

## Next exact step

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
