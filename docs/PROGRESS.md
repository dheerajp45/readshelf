# Progress

Where we are and the exact next step. What is built: [STATUS.md](STATUS.md).

## Current

- **Phase:** search pages, link previews and structured data (D130) on `feat/seo-pages`, in review as a pull request. Reading pack D123–D129 is merged.
- **Blocked:** nothing.
- **Last updated:** 2026-12-29

## Next exact step

1. Owner: review and merge the `feat/seo-pages` pull request once its checks pass. (Render runs database migrations itself on each deploy.)
2. Owner: before launch, on the real domain: set `NEXT_PUBLIC_APP_URL` (sitemap, canonical links and preview images use it), Google's redirect address, `WEB_ORIGIN`, and `NEXT_PUBLIC_ABUSE_EMAIL`; then add the site to Google Search Console and submit `/sitemap.xml`.
3. Owner: try it on a real phone: the reading pack and the new public pages.
4. After the domain, when the owner asks: forgot password and confirmation emails.

## Do not do yet

- Catalog, collections, books kept on the device: not approved (exports and highlight search are now D124, D125)
- Forced dependency upgrades (`npm audit fix --force`)
- "Forgot password" and confirmation emails, until the owner asks

## Agent handoff checklist

1. Read AGENTS.md → RULES → DECISIONS → PROGRESS → STATUS
2. Obey Next exact step only
