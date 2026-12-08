# Progress

Where we are and the exact next step. **Detailed tracker: [STATUS.md](STATUS.md).**

## Current

- **Phase:** Google-only auth change (D103) implemented and verified; PR raised for review. Final legal review remains pending.
- **Status:** Milestones 1–7 approved; P007 waived for launch (human 2026-12-08)
- **Blocked:** Nothing
- **Last updated:** 2026-12-08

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

1. Review/merge the Google-only auth PR when ready (no merge unless asked).
2. Sign in with a real Google account in the browser to confirm the consent round trip (credentials are in
   `apps/api/.env`; API + web already return a live Google consent URL). Then add the deployed origin/callback.
3. Review legal pages and set `NEXT_PUBLIC_ABUSE_EMAIL` before public use.
4. Choose hosting/background scheduling and isolate dev/beta resources using DEPLOYMENT.md. Guidance only so far.
   A staged beta is not required for Google login — it is only a hosting cost/risk choice. Real user traffic still
   needs hosting, a published (not "Testing") Google app for non-test-user accounts, and the abuse email set.

## Do not do yet

- Catalog / API keys / production deploy unless asked
- Merge or deploy the auth PR unless asked

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
