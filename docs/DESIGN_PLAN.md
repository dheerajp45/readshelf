# Readshelf UI and UX redesign — implementation handoff

Updated 2026-12-10. Implementation is underway; the auth reference below is now implemented and verified.

## 1. How an agent should use this plan

Read `AGENTS.md`, `docs/RULES.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`,
`apps/web/PRODUCT.md`, and this plan before changing the UI. Before Next.js code, read
`apps/web/AGENTS.md` and the relevant installed Next.js documentation. Load the house
`ui-design` skill and Impeccable. The owner's explicit decisions below supersede the old
earlier warm-paper/green proposals; the house skill and CSS now use the approved palette.

This plan covers the overall redesign, with the authentication screens specified in the
most detail. Its implementation entries distinguish completed slices from remaining planned work.
The supplied mockups are proposed visual references, not automatically approved pixel specifications.
Implement one coherent slice at a time and preserve existing functional behavior.
Do not commit, deploy, migrate a database, or add deferred features as part of visual work.

### Implemented auth reference (2026-12-10)

The owner approved `readshelf_sign_in_sign_up_open_book_spread.html` from Downloads
and requested implementation with consistent dark mode and responsive verification.
This reference supersedes earlier auth mockup styling: unframed information on the left;
compact icon/wordmark and hairline, sans-serif auth heading, outlined 48px Google action
on the right; subtle binding and stacked paper edges; orange ribbon. Keep the existing
Literata / Source Sans 3 fonts. The desktop spread is up to 960px with a 600px minimum
height; tablet page padding is 32px, desktop 48px. Below 768px, show one white page up
to 420px wide. White paper and dark text are intentional in both app themes, at every width.
The shared theme switch uses the same saved preference as the landing page.

Production behavior stays in the real Google auth form. Reference-only preview tabs,
fake OAuth feedback/reset, and legal preview modals are excluded. Keep separate auth
routes, actual legal links, explicit consent, and safe return URLs. No dependencies added.

Implementation: `auth-book.tsx` and namespaced `auth-book.css` own the spread;
`google-sign-in-form.tsx` owns consent and OAuth state; `theme-toggle.tsx` owns the
shared saved-theme control. The existing Turbopack CSS rule processes all CSS through
Tailwind; use prefixed component CSS here instead of CSS-module class exports.
Verified both routes at 375, 768, 1024, and 1440px in light/dark; browser review includes
short-phone layout with ordinary scrolling. Real Google consent remains a separate check.

### Implemented Library reference (2026-12-10)

The owner supplied `readshelf_library_library.html` and approved implementation on `/library`.
The source controls composition: white/dark sidebar, 248px desktop and 216px tablet navigation,
fluid content up to 1160px, real usage beneath Library, search plus grid/list controls, a compact
Continue reading strip, neutral 2:3 covers, thin orange progress, and always-accessible book menus.
Use content-width grid breakpoints so the sidebar never forces cramped tablet columns.
Mobile has a solid top bar, theme switch, navigation sheet, stacked controls, and two cover columns.
The library follows the app theme everywhere, unlike the auth book's intentional white pages.

Production adaptations: use real user/book/quota data, retain Log reading, only show implemented
Library/Settings destinations, omit demo state controls and fake navigation, keep sentence-case
labels, and use the existing fonts and icons. Covers use title/author typography because the API
has no cover-image source. Empty, search-empty, loading, error, quota and upload states come from
actual state. Continue reading is omitted without a saved position; its destination is chosen by
server progress update time, not book metadata edits. PDF page numbers and EPUB chapter labels
use the saved position; percent remains furthest progress (D050), not an invented current-page ratio.

The library GET response now includes `currentPosition` and `progressUpdatedAt` from the existing
reading-progress relation, scoped by the existing user-owned book query. No schema migration,
new endpoint, extra per-book fetch, or change to progress writes. Metadata edits preserve these
fields in the client cache. Existing read/download/edit/delete/log/upload flows remain connected.

Verified both grid and list at 375/768/1024/1440px, light and dark; actual renders inspected.
Interaction tests use authenticated API fixtures, never sample books in production code.
See STATUS.md for checks and current limitations.

### Confirmed requirements

- Readshelf is a place to read your books, keep notes, and continue across devices.
- Lead public copy with books, reading, privacy, and continuity. Do not headline the product
  as a PDF/EPUB utility. Format names remain appropriate in upload guidance and format-specific controls.
- The brand palette is orange `#F0944F`, near-black `#0D0D0D`, and light gray `#EFF0F3`.
- Sign-in and sign-up must look like an **open book**: information on the left page,
  the authentication action on the right page. This is not two unrelated cards.
- Reading and studying have equal priority.
- On desktop and sufficiently wide tablets, annotations open beside the book when requested
  and stay open while studying. Navigating to an annotation does not dismiss that panel.
- Mobile defaults to vertical scrolling, with page turning still available.
- Every page supports mobile, tablet portrait/landscape, desktop, and light/dark app themes.
- Preserve email/password and Google sign-in (D106), explicit account creation/terms acceptance, privacy, and saved-position semantics.

### Proposed details, ready for visual review

The exact copy, measurements, page surface treatments, and mockup composition below are concrete
implementation recommendations. They do not reopen the confirmed palette, open-book structure,
reader priorities, or mobile default. New SEO routes, settings route splits, and public showcase
indexing need scope decisions before shipping. Do not infer approval for unrelated new features.

## 2. Product language and page inventory

### Messaging hierarchy

- Main promise: **Your books. Your place. Wherever you read.**
- Supporting sentence: **Keep your books, notes, and reading progress together. Pick up on another device when you're ready.**
- Main acquisition action: **Start your shelf**.
- Returning-user action: **Sign in**.
- In-product language: Library, Read, Continue reading, Notes, Highlights, Bookmarks, Display, Save progress.
- Mention an internet connection where availability matters. Cross-device sync is not a promise of instant,
  conflict-free, or offline synchronization. Do not claim encrypted/private file sharing or end-to-end encryption.
- Avoid headlines such as "The best online PDF and EPUB reader", unsupported usage numbers,
  testimonials, ratings, fake badges, or promises that all controls work identically for every book.

### Pages and navigation

| Area | Route or destination | Plan |
|---|---|---|
| Landing | `/` | Public overview of reading, notes, and continuity; this is the landing page |
| Sign in | `/sign-in` | Open-book spread for returning readers |
| Sign up | `/sign-up` | Same spread with explicit account creation and terms consent |
| Home | `/home` | Private reading activity (totals, streaks, heatmap) — default post-sign-in (D109) |
| Library | `/library` | Private books, search, upload, progress, actions |
| Reader | `/read/[id]` | Shared reading/studying workspace with format-aware controls |
| Settings | `/settings` | Account, reading, appearance, devices, integrations; sections first |
| Showcase | `/u/[username]` | Only deliberately public books and progress |
| Legal | `/terms`, `/privacy`, `/report` | Readable documents and contact/report information |
| Not found | Existing not-found boundary | Helpful return to the app or home |
| SEO candidates | Reading across devices, personal book library, reading notes, webhook integration | Proposed dedicated public pages; confirm URLs and content scope before implementation |

The previously discussed `/pdf-reader` and `/epub-reader` acquisition pages are not the default
launch recommendation under the revised positioning. Research may support format-specific help
later; do not silently build them or present them as approved routes. Catalog and API keys remain deferred.

## 3. Shared visual foundation

### Color roles

| Role | Proposed treatment |
|---|---|
| Main ink / dark app ground | `#0D0D0D` |
| Light app ground / light text on dark | `#EFF0F3` |
| Single brand accent | `#F0944F` |
| Auth book pages | White, intentionally still light on a dark background |
| Light-theme secondary text | Neutral dark gray; verify contrast on its actual surface |
| Borders and disabled surfaces | Neutral gray derivatives of the base palette |
| Primary general action | Near-black with light text; reversed in dark mode |
| Accent treatment | Bookmark ribbon, selected control detail, progress, restrained emphasis |
| Destructive / error | Semantic destructive role, not an extra decorative brand color |

Do not use orange for small text on light gray or white. Use near-black text on orange.
On light surfaces, links use underlined ink; orange can reinforce an active state but cannot
be its only signal. Focus indicators must contrast with adjacent surfaces: a dark ring on
light backgrounds, orange/light ring on dark backgrounds. Never trade keyboard visibility for branding.
The auth Google control uses an outlined light surface and ink label. Follow current Google branding
guidelines if adding the official mark; do not improvise a colored G or recolor a brand asset.

### Typography, spacing, and shape

- Retain Literata for headings/book text examples and Source Sans 3 for interface copy.
  Add no new font dependency merely to decorate counts or labels.
- Proposed scale: landing H1 56–64 desktop / 40–48 mobile; section headings 32–36;
  auth/app H1 28–32; body 16 with comfortable line-height; helper 13–14; metadata 12–13.
- Use 400–500 weights; reserve 600 for rare emphasis. No uppercase tracked eyebrows.
- Use the 4px spacing system: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.
- Hairline dividers and small radii: input 4px, button 6px, dialog/sheet 8px.
- Shadows only for useful elevation and the auth book. No glows, gradient text, glass, floating blobs,
  hover enlargement, infinite animation, or fake statistics.
- The book metaphor is literal in authentication and restrained in covers/landing/404.
  Settings and normal app containers must not become miniature books.

### Responsive contracts

Use available width and content fit, not device detection. Starting breakpoints: 640 / 768 / 1024 / 1280.
Verify 375, 390, 768, 1024, and 1440 CSS-pixel widths, including short landscape heights.
Use natural page scrolling, safe-area padding, visible focus, and at least 44px touch targets
for key mobile controls. Do not fix heights in ways that clip translated text, validation, or browser zoom.

## 4. Sign-in and sign-up — the open-book spread

### 4.1 Composition and visual hierarchy

> The paper, edges, cover and ribbon described here are superseded by D116.

The full screen is a quiet surface holding one open book. At desktop size, use an approximately
960px-wide spread with two equal pages. The whole book should be recognizable before reading the copy.
Use a shared wrapper and a center seam: the pages must touch at the binding, with no card gap.
Nominal height is about 600px, but content determines the minimum, especially on sign-up.

The book has white pages, shallow outer corner rounding, subtle bottom/outer page-edge lines,
and a soft offset shadow. The narrow center fold may have a subtle neutral shadow to communicate
binding; it is the only gradient-like material shading proposed. Avoid perspective transforms,
curling 3D pages, page-flip navigation, rough torn edges, or grain that reduces text clarity.

A short orange bookmark ribbon hangs from the top of the right page. It is decorative, not a button.
Use a simple notched end. Leave clearance around the title and controls. Small roman page numbers
`i` and `ii` appear at the bottom on the two-page spread and are hidden from assistive technology.

Outside the book: a discreet back-to-home link and optional app-theme control. No marketing header
with competing navigation, cover carousel, advertisements, or separate promotional cards.

### 4.2 Left page — useful information

The left page contains unframed editorial information with ample margin. It explains why someone is here;
it does not contain authentication fields or fake reviews. Use the same content for both auth routes
to keep the spread stable when switching between them.

Proposed copy, in reading order:

1. Heading: **A place for every chapter.**
2. Body: **Keep your books, notes, and place together. Pick up on another device when you're ready.**
3. A short, quiet divider.
4. Three plain lines: **Your own library. / Notes that stay with the book. / Your place across devices.**
5. Closing line: **Private by default. Yours to return to.**

Use a serif heading and readable sans body, without an inner frame or floating card. No daily quote rotation, stock people, mascots, or new content API.
If a real public-domain quote is used later, verify the wording and source and replace the information
plate intentionally; do not show both at full prominence.

### 4.3 Right page — sign in

Suggested reading order:

1. Readshelf wordmark with a short rule; no decorative Unicode ornament.
2. H1: **Open your shelf**.
3. Supporting sentence: **Pick up where you left off.**
4. Context: **Use your Google account to continue.**
5. Full-width outlined button, minimum 44px tall: **Continue with Google**.
6. Inline error region directly associated with the action, when needed.
7. Secondary route: **New here? Create an account**.
8. Quiet links: **Terms** and **Privacy**.

The form group is vertically balanced within the right page; text and controls are left-aligned.
Keep it approximately 300–336px wide, with 48px outer page padding on a roomy desktop spread.
The logo must not dominate the H1. D106 later approved email/password sign-in alongside Google,
so email and password fields and the separator between the two methods are part of the current
sign-in and sign-up pages. Remember-me, password reset, and extra identity providers remain excluded.

### 4.4 Right page — sign up

Use the same book and left page, with the following right-page changes:

- H1: **Start your shelf**.
- Supporting sentence: **A home for your books and the notes you keep.**
- Context: **Create your account with Google.**
- An unchecked, labeled terms checkbox **before** the Google button. Preserve the current acknowledgement:
  **I'll only upload files I have the right to store. I agree to the terms and have read the privacy notice.**
- Button: **Continue with Google** stays available on signup; missing consent opens an accessible dialog (D109) with the rights acknowledgement, Terms/Privacy links, unchecked checkbox, and **Agree and continue**. Cancel closes without OAuth. Email signup still uses the page checkbox. Google disables only while a request is pending.
- Secondary route: **Already have an account? Sign in**.

The registration route itself and the heading establish account creation; retain the recognizable
Google action label rather than adding a second competing "Sign up" button.
Keep terms/privacy links individually focusable and identifiable. Consent is never prechecked.
The checkbox hit area and text wrap must be comfortable on phones. Do not reduce legal copy to unreadable size.

### 4.5 Auth behavior that must survive the redesign

The source of existing behavior is `apps/web/src/components/auth/google-sign-in-form.tsx`.
Keep its `createAccount` distinction, `safeAuthNext`, `requestSignUp`, `termsAccepted`, callback URL,
error callback handling, disabled/pending state, and error mapping. Extract presentation around it
instead of rewriting the authentication protocol. Preserve the `next` parameter when switching routes.

| State | Required behavior |
|---|---|
| Sign-in ready | Google action enabled; no fake consent checkbox |
| Sign-up before consent | Page checkbox unchecked; Google opens consent dialog (D109) |
| Sign-up after consent / dialog agree | OAuth proceeds; no route transition merely from checking |
| Opening Google | Prevent repeat submissions; text becomes "Opening Google…"; announce progress |
| OAuth cancelled | Visible inline explanation and retry; preserve safe return destination |
| Network failure | Explain that sign-in could not be reached; allow retry |
| Server policy error | Use the existing mapped error; do not reveal account information |
| Successful callback | Existing approved callback flow returns to safe destination |
| Long error text | Page grows/scrolls; action and route-switch link remain reachable |

Do not label all errors as cancellation. A spinner may run only during real pending work; reduced-motion
users still get text feedback. Do not rely on toast-only errors or automatically retry OAuth.

### 4.6 Mobile, tablet, and dark theme

- **Below 768px:** one right-hand page, width up to 420px, with 16px outside margin and 24–32px inside.
  Hide the left plate, center seam, and page numbers. Retain the ribbon, wordmark, H1, short benefit line,
  auth action, consent when applicable, error region, and route switch. Mobile must still feel like a
  page from the same book, not an unrelated generic sign-in card.
- **768–1023px:** show the spread only while both pages fit legibly. Use about 32px page padding and
  a smaller plate heading. If text zoom or available width makes either page cramped, switch to one page.
- **Desktop:** center the spread when it fits; allow ordinary vertical scrolling on short windows.
- **Dark app theme:** outside surface becomes near-black. The book remains white with ink text;
  the orange ribbon remains. Scope this exception to the book, including its checkbox, links, disabled
  button, error text, focus ring, and any theme-provider styles. Do not accidentally inherit white text.
- A screen keyboard, browser toolbar, safe area, or 200% zoom must never cover essential controls.

### 4.7 Motion

Optional single entrance: book opacity and 8px vertical settle over 240ms; ribbon settles once after it.
Use one ease-out curve and an immediately visible reduced-motion state. No animations between sign-in
and sign-up are required. Do not use page flips, looping ribbons, moving shadows, or parallax.

## 5. Landing page

Lead with the reading promise, then demonstrate the product. Max content width about 1120px.

1. **Navigation:** Readshelf, Reading, Notes, Across devices; Sign in and Start your shelf. The middle
   links can initially be section anchors. On mobile, use a compact accessible menu.
2. **Hero:** "Your books. Your place. Wherever you read." Supporting copy from section 2, one primary
   Start your shelf action and one "See how it works" anchor. Show a small shelf/open-book preview.
3. **Continue reading:** a real UI fragment demonstrating return to a saved position. Label any
   invented book/progress used in a mock as illustrative; replace with reviewed demo content before shipping.
4. **Notes and highlights:** one useful example beside its passage. Avoid a generic icon-card grid.
5. **Across devices:** explain that reading progress and notes follow the account while online.
   Show a restrained responsive reading preview; do not imply a native app exists.
6. **Private library:** explain owner-only uploads and deliberate public-shelf opt-in.
7. **Integrations:** a quiet webhook mention with accurate documentation, not a fake API request.
8. **Final action:** Start your shelf. Footer links only to working destinations.

No catalog band or Browse catalog action until catalog exists. Do not advertise personal API keys.
Do not introduce a separate format feature section as the primary product story.

## 6. Library and app shell

- Desktop sidebar roughly 248px; mobile top bar and navigation sheet. Active navigation uses a
  clear state with text/icon treatment; no bright filled navigation stack.
- Header: Library, real storage/book totals, Upload book. On mobile, allow natural stacking.
- Search is immediate and understandable; view switching is secondary and should only ship with
  a functional grid/list implementation. Long titles wrap or truncate with accessible full names.
- Covers are 2:3, neutral, typographic where existing metadata has no image. Show title, author,
  and a restrained progress line. Actions are available on touch and keyboard, not just hover.
- Keep read, download, metadata edit, delete, and public-shelf opt-in where currently supported.
- Upload uses real accepted-format guidance, quota, file progress, and failure recovery. This is a
  place where "PDF or EPUB" helps the user make a decision and should remain visible.
- Empty state: "Your shelf is empty" / "Add a book to start reading." One Upload book action.
- Search empty: show the search term and Clear search. Loading uses static cover placeholders.
- Errors preserve entered search and available data; Retry must not create duplicate uploads.

## 7. Reader — approved UX direction

The reader stays a single route. Its mode is reading with accessible studying tools; adding a
new Study progress mode is not part of this plan. Read/Skim continues to mean the existing progress rules.

### Hierarchy and responsive panels

- A compact top bar provides return to Library, book title, saving state, and clear access to annotations,
  display options, and secondary actions. Keep manual Save progress reachable at every width.
- On desktop and wide tablets, open an annotations panel alongside the book on demand. It remains
  open until closed. Selecting a saved passage jumps the reading surface while keeping the panel open.
- Do not open the study panel by default. Equal priority means discoverable access and useful workspace,
  not permanently shrinking the book. Show Notes, Highlights, and Bookmarks as clear destinations.
- Chapters/contents and annotations must not create two side panels that squeeze the page below a
  readable width. Prefer one auxiliary panel at a time when space is constrained.
- On mobile/narrow tablets, use a full-height sheet for annotations. Jumping to a location returns to
  the text, preserves position, and leaves an obvious way to reopen annotations. Keep a draft in the
  current session if a recoverable network failure occurs; do not imply cross-device draft sync.
- Vertical scrolling is the default; page mode remains an explicit alternative. Preserve current
  position when switching mode, resizing, changing font settings, or rotating the device.
- The book must never be underneath fixed action buttons or a note editor keyboard.

### Reading and annotation controls

- Reflowable books: publisher/approved font options, text size, line spacing, layout, and book themes.
  Preserve publisher content unless the selected reading theme requires changes.
- Fixed-page books: page navigation and zoom; add fit-width/fit-page as a scoped reader improvement
  after verifying the renderer's current behavior. Never promise reflow or change document layout.
- Selection should offer Highlight and Add note near the selected passage, with a keyboard-accessible
  fallback. Preserve supported annotation color IDs; semantic annotation colors are separate from branding.
- Plain notes at the current location remain possible. Do not replace existing notes with only quote notes.
- Bookmarks, logs of outside reading, intentional backward Save progress, Read/Skim, and device-update
  handling must survive the visual refactor. Do not automatically jump to another device's place.
- Use honest progress: fixed-page counts when valid, percentage/location for reflowable books.
  Format names need not be prominent in the chrome; show them only when they explain a control.

### Reader states and acceptance

Cover initial download/opening, restoring position, ready, selection, saving, saved, retryable save failure,
book unavailable, empty notes, long notes, loading annotations, and newer progress from another device.
Use actual state from existing hooks. A mockup label of "Saved" must never become a hard-coded product status.
Keep reading and annotation text private. The present source may need layout/component work; do not
change API contracts or progress math just to simplify presentation.

## 8. Settings, showcase, legal, and not-found

- **Settings:** clear section headings and rows; label/description on the left, control on the right;
  stack on mobile. Account, Reading, Appearance, Devices, and Integrations organize the existing functionality.
  Separate routes are optional pending scope approval. Webhooks remain progressively disclosed; no API-key UI.
- **Danger zone:** always last. Preserve Google reauthentication/email confirmation and exact deletion scope.
- **Showcase:** public name/username and opted-in books/progress, with useful empty/unavailable states.
  Do not invent public page counts, joined dates, or activity totals unless supplied by the API and approved.
  Never distinguish a private profile in ways that leak information beyond the existing response contract.
- **Legal:** comfortable 65ch measure, heading hierarchy, real effective date, restrained rules;
  no decorative card grid. Retain the actual contact/setup state rather than inventing an abuse mailbox.
- **404:** small book motif, "This page is missing from the shelf", useful home link. Keep the action obvious.

## 9. SEO and discoverability

- Position the home page around reading books and continuing across devices. Suggested title:
  **Readshelf — Your books, wherever you read**. Suggested description: **Keep your books, notes,
  and reading progress together. Read on your devices and pick up where you left off.**
- Public pages need unique useful content, semantic headings, clear links, canonical URLs, social images,
  and crawlable server-rendered text. Sitemap entries must use the configured production origin.
- Validate search intent before finalizing keyword targets or adding routes. Do not create format-targeted
  pages merely because they appeared in an earlier brainstorm.
- Private app/auth routes should not be indexed. Authentication/authorization protects content;
  robots directives are not a security mechanism. Choose public showcase indexing policy explicitly.
- Avoid fabricated structured-data reviews, ratings, offers, or unsupported product capabilities.
- Search Console setup is a post-deployment owner task. Do not claim ranking improvements from this plan.

## 10. Implementation slices and file map

| Slice | Work | Likely files / modules | Completion evidence |
|---|---|---|---|
| 1. Shared foundation | Align house rules, map accessible colors, shared buttons/inputs/type | `globals.css`, UI primitives, `brand.tsx`, house skill | Light/dark and contrast checks; no blanket replacement of annotation colors |
| 2. Auth book | Shared spread, left information plate, right forms, mobile page, states | `(auth)/layout.tsx`, sign-in/sign-up pages, `google-sign-in-form.tsx`, proposed `auth-book.tsx` | Responsive visual review and existing Google auth checks |
| 3. Reader layout | Toolbar, persistent desktop annotations, mobile sheet, navigation | `reader-shell.tsx`, `annotations-panel.tsx`, display options | No position loss, keyboard/touch checks, notes panel stays open |
| 4. Reader comfort | Format-aware fit/display/selection improvements | Existing renderer components and hooks | Focused behavior tests plus real-book checks |
| 5. Library/navigation | Shell, covers, search/upload/action states | `(app)` layout and library components | Real list/upload flow; long-title and quota/error states |
| 6. Settings/supporting | Rows, devices, integrations, showcase, legal, 404 | Existing page/components | Privacy and deletion behavior retained |
| 7. Public pages/SEO | Landing story, metadata and approved useful content pages | Root page/layout, approved marketing components/routes | Working links, responsive review, indexing checks |
| 8. Finish | Cross-page consistency, accessibility, performance, design documentation | Scoped cleanup and docs | Checks green; limitations recorded; reviewed `DESIGN.md` describes built UI |

Later approved work includes fullscreen and page views (D107), explicit Save behavior (D108), Home activity (D109), and the private Analytics page with heatmap and Settings grouping changes (D110). Those functional slices are implemented. The broader visual redesign of the interface, including the concern that it feels dull and boxy, remains a separate future discussion.

The owner emphasized auth in this request: **foundation plus auth is the first implementation slice**.
The reader brief is already confirmed and follows it. Planning does not authorize completing every slice
in one unreviewed change. No new package is needed merely to draw the book: build its layout semantically.
Do not ship the mockup HTML or screenshots as the authentication interface.

## 11. Verification checklist for the implementing agent

- Check 375/390px mobile, 768px tablet portrait, 1024px landscape, and 1440px desktop; also short heights,
  long titles, long errors, 200% zoom, keyboard navigation, reduced motion, and both app themes.
- Auth: consent cannot be skipped; Google action disables during pending; errors are announced;
  safe return path and sign-in/sign-up switching survive. Email/password forms follow D106.
- Reader: saved position survives open/reopen, mode/size changes, rotation, and panel changes;
  selection works with mouse and touch; note errors preserve drafts; sync errors have a recovery action.
- Do not merely change a snapshot to make a test pass. Add focused tests for changed behavior such as
  panel persistence or responsive annotation navigation; reuse existing auth and reader coverage.
- Run required web lint/typecheck, relevant unit tests, and auth/reader E2E checks where applicable.
  Broaden to root checks when shared/API code changes. Document runtime checks that remain unverified.
- Update STATUS and PROGRESS after each slice, DECISIONS for approved product changes, and CREDITS
  for any new dependency/asset source. Record the built design system after implementation, not fiction in advance.

## 12. Review artifacts and status

- `design/mockups.html`: self-contained interactive planning prototype; view/theme controls are for review.
- `design/render-mockups.mjs`: repeatable local screenshot/validation script; no application server needed.
- `design/previews/`: PNGs of sign-in, sign-up, mobile, dark auth, landing, and reader study layout.
- The prototypes do not connect to Google or the backend. Sample book text, progress, notes, and titles
  are invented demonstration content, labeled as such in the review interface. Google authentication is not simulated as success.
- The book-spread structure, palette, copy positioning, and reader behavior are based on confirmed owner
  requirements. These exact mockup pixels are **proposed for review**, not approval to change product behavior.
- This is an authored HTML/CSS visualization, not AI image generation. Core UI must remain live text and controls.

### What the next agent must not rediscover

Do not ask again which palette, whether auth should be a book, which side contains the form,
whether reading or studying matters more, whether mobile scrolls by default, or whether desktop
annotations should remain open. Those answers are settled. Read the current decision record,
inspect the proposed visuals, and implement the requested slice when the owner asks to build.
