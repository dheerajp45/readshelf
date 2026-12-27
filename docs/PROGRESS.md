# Progress

Where we are and the exact next step. What is built: [STATUS.md](STATUS.md).

## Current

- **Phase:** reading pack D123–D129 (daily review, export, Highlights page, Back to page N, shortcuts, easy-read fonts, yearly goal) built on `feat/reading-pack`, in review as a pull request.
- **Blocked:** nothing.
- **Last updated:** 2026-12-27

## Next exact step

1. Owner: review and merge the `feat/reading-pack` pull request once its checks pass.
2. Owner: right after merging, apply the two new migrations to the live database: `npm run db:deploy -w api`. Until then, pages that read books fail.
3. Owner: try it on a real phone: Today's highlights, Highlights page, export, Back to page N, fonts, yearly goal.
4. Later, when the owner asks: forgot password and confirmation emails.

## Do not do yet

- Catalog, collections, books kept on the device: not approved (exports and highlight search are now D124, D125)
- Forced dependency upgrades (`npm audit fix --force`)
- "Forgot password" and confirmation emails, until the owner asks

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
