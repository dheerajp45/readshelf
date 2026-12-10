# Design review artifacts

The detailed implementation handoff is [DESIGN_PLAN.md](../DESIGN_PLAN.md).

Open [mockups.html](mockups.html) to switch between sign-in, sign-up, landing, reader, and light/dark
themes. This is a planning prototype; Google, reading controls, and notes do not connect to production data.
The consent checkbox and view/panel toggles are functional demonstrations. They are not application tests.

## Review images

- [Desktop sign-in](previews/sign-in-desktop.png)
- [Desktop sign-up](previews/sign-up-desktop.png)
- [Mobile sign-up](previews/sign-up-mobile.png)
- [Dark auth](previews/sign-in-dark.png)
- [Landing direction](previews/landing-desktop.png)
- [Desktop study panel](previews/reader-study-desktop.png)
- [Mobile reader](previews/reader-mobile.png)

These exact visual treatments are proposed for review. The palette, left-information/right-auth book
structure, equal reading/studying priority, on-demand persistent desktop study panel, and mobile scrolling
default are confirmed owner requirements. Example books, passages, notes, and progress are authored
illustrations, not real user data, quotations, or claims.

## Reproduce

From the repository root:

```sh
node docs/design/render-mockups.mjs
```

Uses the project's existing Playwright/Chromium installation and starts no application server. Fonts are
embedded from the existing project families. `font-licenses/` contains their upstream OFL notices.
The rendering script fetches fonts only if the source has its initial `FONT_EMBED` marker.
Verification results are in `previews/verification.json`; they apply only to the planning prototype.

## Provenance

The mockups were authored in HTML/CSS and rendered by Chromium on 2026-12-10. No AI image-generation
API was called. Source: `mockups.html`; renderer: `render-mockups.mjs`; design brief: `../DESIGN_PLAN.md`.
Google Fonts supplies Literata and Source Sans 3 under the SIL OFL. The arrow is simple geometric SVG.
No photo, external book cover, customer testimonial, or production user content is included.

Do not ship these PNGs or the standalone prototype as the application UI. The real implementation
must use semantic components, the existing auth client, and the real reader engines/hooks.
