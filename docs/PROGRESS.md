# Progress

Where we are and the exact next step. What is built: [STATUS.md](STATUS.md).

## Current

- **Phase:** audit fixes (D117–D122) are merged and deployed. `feat/email-sign-up` turns webhooks and email sign-up back on, and lets email accounts upload. In review as a pull request.
- **Blocked:** nothing. The live shared secret matches; real sign-in and upload still need the owner's check.
- **Last updated:** 2026-12-25

## Next exact step

1. Owner: update the database this computer uses: `npm run db:deploy -w api` (adds `20261225000000_audit_hardening`). Until then, the library and uploads fail.
2. Owner: try it with real books: upload, read, close, reopen; sign out another browser; an EPUB and a PDF on a real iPhone.
3. Owner decides: public contact email (`NEXT_PUBLIC_ABUSE_EMAIL`), who runs Readshelf, country, minimum age, how long takedown records are kept.
4. Owner: merge the `feat/email-sign-up` pull request once its GitHub checks pass.
5. Deploy in the order in [DEPLOYMENT.md](DEPLOYMENT.md).

## Do not do yet

- Catalog, collections, books kept on the device: not approved (exports and highlight search are now D124, D125)
- Forced dependency upgrades (`npm audit fix --force`)
- "Forgot password" and confirmation emails, until the owner asks

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
