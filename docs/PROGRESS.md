# Progress

Where we are and the exact next step. What is built: [STATUS.md](STATUS.md).

## Current

- **Phase:** audit fixes (D117–D122) on `fix/audit-hardening`. Built and checked locally; in review as a pull request. Not merged or deployed.
- **Blocked:** deployment needs the owner's accounts, secrets and choices below.
- **Last updated:** 2026-12-25

## Next exact step

1. Owner: update the database this computer uses: `npm run db:deploy -w api` (adds `20261225000000_audit_hardening`). Until then, the library and uploads fail.
2. Owner: try it with real books: upload, read, close, reopen; sign out another browser; an EPUB and a PDF on a real iPhone.
3. Owner decides: public contact email (`NEXT_PUBLIC_ABUSE_EMAIL`), who runs Readshelf, country, minimum age, how long takedown records are kept.
4. Review and merge the pull request once its GitHub checks pass.
5. Deploy in the order in [DEPLOYMENT.md](DEPLOYMENT.md).

## Do not do yet

- Catalog, API keys, note search, exports, collections, books kept on the device: not approved
- Forced dependency upgrades (`npm audit fix --force`)
- Turning webhooks on, until the owner asks

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
