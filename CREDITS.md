# Credits

This project is built on open-source work. Thank you to everyone below.
**Rule for contributors and agents:** when you add a library, component, font, icon set, or design resource, add a row here (name, link, license, where it's used).

_Last updated: 2026-12-25_

## UI components and design

| What | Link | License | Used for |
|---|---|---|---|
| shadcn/ui (components copied into `apps/web/src/components/ui`: button, input, label, dialog, alert-dialog, dropdown-menu, progress, sonner, checkbox, skeleton, tooltip, sheet) | https://ui.shadcn.com | MIT | All app UI building blocks |
| shadcn `cn` | https://github.com/shadcn-ui/cn | MIT | Merging Tailwind class names |
| Radix UI Primitives | https://radix-ui.com/primitives | MIT | Accessible dialogs, menus, checkbox, etc. (under shadcn); reader Display popover |
| Lucide icons (`lucide-react`) | https://lucide.dev | ISC | All icons |
| Sonner | https://sonner.emilkowal.ski | MIT | Toast notifications |
| next-themes | https://github.com/pacocoursey/next-themes | MIT | Light / dark / system theme |
| tw-animate-css | https://github.com/Wombosvideo/tw-animate-css | MIT | Dialog/menu enter-exit animations |
| class-variance-authority | https://github.com/joe-bell/cva | Apache-2.0 | Component variants |
| Tailwind CSS | https://tailwindcss.com | MIT | Styling |
| unslop (design rules, by Damir Sokolovsky / @heydamir) | https://github.com/heydamir/unslop | CC BY 4.0 | Ideas adapted into our own anti-"AI slop" checklist in `.claude/skills/ui-design/SKILL.md` (the skill itself is not installed) |

## Fonts

| Font | Link | License | Used for |
|---|---|---|---|
| Literata (TypeTogether for Google) | https://fonts.google.com/specimen/Literata | SIL Open Font License 1.1 | Headings and book titles; a 400 italic woff copy from Fontsource in `apps/web/src/app/fonts/og/` for link-preview images; embedded in the design review prototype (`docs/design/mockups.html`, license under `docs/design/font-licenses/`) |
| Source Sans 3 (Adobe) | https://fonts.google.com/specimen/Source+Sans+3 | SIL Open Font License 1.1 | Design review prototype only (license under `docs/design/font-licenses/`) |
| Geist and Geist Mono (Vercel) | https://vercel.com/font | SIL Open Font License 1.1 | Interface text; Geist 400/600 woff copies from Fontsource in `apps/web/src/app/fonts/og/` draw the link-preview images |
| Atkinson Hyperlegible Next (Braille Institute; font files from the `@fontsource/atkinson-hyperlegible-next` 6.0.0 package) | https://github.com/googlefonts/atkinson-hyperlegible-next | SIL Open Font License 1.1 | "Easy read" book font in the EPUB reader (D128); Latin regular + bold in `apps/web/public/fonts/`, licence text beside them |
| OpenDyslexic (Abbie Gonzalez; font files from the `@fontsource/opendyslexic` 6.0.0 package) | https://opendyslexic.org | SIL Open Font License 1.1 (Reserved Font Name "OpenDyslexic"; files are Fontsource's unmodified Latin subsets, shown under the original name) | "Dyslexia friendly" book font in the EPUB reader (D128); Latin regular + bold in `apps/web/public/fonts/`, licence text beside them |
| PDF.js runtime files (served from `/pdfjs/`, licences in the same folders) | https://github.com/mozilla/pdf.js | OpenJPEG BSD-2-Clause · JBIG2 and Foxit fonts (PDFium) BSD-3-Clause · qcms MIT · Adobe CMaps BSD-3-Clause · colour profile CC0 · Liberation fonts GPL-2.0 with font exception | Scanned pages, CJK text, standard fonts and colours in PDFs |
| Vercel Analytics (`@vercel/analytics`) | https://github.com/vercel/analytics | MIT | Page view counts |

## Web app (`apps/web`)

| Library | Link | License | Used for |
|---|---|---|---|
| Next.js | https://nextjs.org | MIT | Web framework, `/api` rewrite proxy |
| React / React DOM | https://react.dev | MIT | UI |
| TanStack Query | https://tanstack.com/query | MIT | Data fetching, loading/error states |
| Better Auth (client) | https://better-auth.com | MIT | Google sign-up / sign-in and sessions in the browser |
| PDF.js (`pdfjs-dist`) | https://mozilla.github.io/pdf.js | Apache-2.0 | In-browser PDF reader (`/read/[id]`) |
| epub.js | https://github.com/futurepress/epub.js | BSD-2-Clause | In-browser EPUB reader (`/read/[id]`) |
| JSZip (existing epub.js dependency) | https://stuk.github.io/jszip/ | MIT | Generates original-text EPUB fixtures for reader browser tests |

## API (`apps/api`)

| Library | Link | License | Used for |
|---|---|---|---|
| Express | https://expressjs.com | MIT | HTTP server |
| Better Auth | https://better-auth.com | MIT | Google OAuth, accounts, sessions, account deletion |
| Prisma ORM + `@prisma/adapter-pg` | https://www.prisma.io | Apache-2.0 | Database schema, migrations, queries |
| node-postgres (`pg`) | https://github.com/brianc/node-postgres | MIT | Postgres driver (Neon) |
| AWS SDK for JavaScript v3 (S3 client + presigner) | https://github.com/aws/aws-sdk-js-v3 | Apache-2.0 | S3-compatible storage, signed upload/download URLs |
| PDF.js (`pdfjs-dist`) | https://mozilla.github.io/pdf.js | Apache-2.0 | Counting PDF pages, detecting password-protected PDFs |
| fflate | https://github.com/101arrowz/fflate | MIT | Making test EPUB files |
| fast-xml-parser | https://github.com/NaturalIntelligence/fast-xml-parser | MIT | Reading EPUB package files |
| Zod | https://zod.dev | MIT | Input validation |
| express-rate-limit | https://github.com/express-rate-limit/express-rate-limit | MIT | Rate limits |
| Helmet | https://helmet.js.org | MIT | Security headers |
| dotenv | https://github.com/motdotla/dotenv | BSD-2-Clause | Loading `.env` |

## Infrastructure

| What | Link | License | Used for |
|---|---|---|---|
| Neon (Lakebase Postgres + Object Storage) | https://neon.com | Hosted service (free plan) | Development database and book-file bucket (D099, D100) |
| Neon CLI (`neon`, global) | https://github.com/neondatabase/neon-pkgs | Apache-2.0 | `neon init` / `neon deploy`, env pull |
| `@neon/config`, `@neon/env` | https://github.com/neondatabase/neon-pkgs | Apache-2.0 | `neon.ts` infrastructure-as-code file |

## Development tools

| Tool | Link | License |
|---|---|---|
| TypeScript | https://www.typescriptlang.org | Apache-2.0 |
| Oxlint + `@cloudflare/oxlint-config` (+ `tsrs`) | https://oxc.rs · https://github.com/cloudflare/oxlint-config | MIT · Apache-2.0 |
| Prettier (+ prettier-plugin-tailwindcss) | https://prettier.io | MIT |
| Vitest | https://vitest.dev | MIT |
| happy-dom | https://github.com/capricorn86/happy-dom | MIT | DOM for web unit tests |
| Playwright | https://playwright.dev | Apache-2.0 |
| tsx | https://tsx.hirok.io | MIT |
| pdf-lib (test fixtures only) | https://pdf-lib.js.org | MIT |
| concurrently | https://github.com/open-cli-tools/concurrently | MIT |

## Content

The landing page shows example titles of public-domain books (Emma, Dracula, Walden, The Time Machine, Little Women) as typographic placeholders — no cover art or text from those books is included.

## Brand assets

Google G mark: supplied in the owner's auth HTML reference and used only on the Google authentication button. Google brand asset, subject to [Google sign-in branding guidelines](https://developers.google.com/identity/branding-guidelines), not an open-source library.
