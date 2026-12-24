# States: not found, server error, offline, session, rate limit, errors, loading

Frames (desktop Light / Dark, mobile Light / Dark in the overview). Desktop Light ids shown; use the Dark and Mobile columns for twins.

## Page-level states

### 404 (page not found, signed out)
- Frames: Desktop Light EHQYrFoPUG (1280 x 800), Mobile Light IpHI9KDNzo, Desktop Dark 6GhZ0f0lum, Mobile Dark z4Z1rB2LL0.
- Signed-out header (logo mark + "Readshelf", theme toggle ghost md **Dark** with moon icon). No app TopBar.
- Centred column, padding-top 64px:
  - Decorative bookshelf illustration (CSS only: spines, one open book with an accent ribbon, board). `aria-hidden`. Keep it simple; do not use an image.
  - Mono "404" (13 muted), margin-top 40px.
  - H1 in Literata 40/400, -0.02em, line-height 1.2: **"This page is missing from the shelf."**
  - Body 16 muted: **"The link may be old, or the page was moved."**
  - Actions (margin-top 32px, gap 8px): primary lg **Go to your library**, outline lg **Back to home**.

### Server error (page did not load)
- Frames: Desktop Light f6dbAaY_Tc, Mobile Light 7cLkJsHYVI, Desktop Dark 8nHrL6ECnL, Mobile Dark zSNFos4Yap. Owner decision: KEEP.
- App shell: R5TopBar with active = none; main panel 728px tall, content centred.
- `role="alert"` block, 480px wide, text balanced: R5EmptyState, icon alert.
  - Title: **"This page didn't load"**
  - Body: **"Something went wrong on our side. Try again in a moment."**
  - Actions (centred, gap 8px): primary md **Try again** (refresh icon), outline md **Go to your library**.

### Offline notice
- Frames: Desktop Light CxrMU4zQUt, Mobile Light UaEA29PaKg, Desktop Dark QM3VteOaVH, Mobile Dark 9tEKmZRHmS. Owner decision: KEEP (D056).
- Shown as a page-level R5Banner tone **warning** at the top of the main panel, inside `role="status"`, above the header:
  - Message: **"You're offline. Reading and saving progress need an internet connection."**
  - No action slot.
- Page behind: the Library grid still renders; the Upload button is disabled (state disabled) because uploads need the network.
- Reading and saving need the connection (copy from Across devices). Do not claim offline reading.

### Session expired
- Frames: Desktop Light 2R3CTlcpWP (941 tall), Mobile Light NFcxFMIZMj, Desktop Dark QyKAOnP5vJ, Mobile Dark fPcYgdQNni.
- Full-page sign-in book (R5AuthBook spread on desktop; page layout on mobile) with the normal sign-in form.
- Above the H1 block fields: `role="status"` R5Banner tone **info**, message **"Please sign in again."** (no action).
- Email and password fields empty; Sign in primary lg full width; Continue with Google outline lg; "New here? Create an account"; Terms / Privacy links.
- Same copy and layout as sign in (see landing-auth.md).

### Rate limited
- Frames: Desktop Light E9MImLX6CU, Mobile Light qxO-e-TzJu, Desktop Dark F4rVKFPBqz, Mobile Dark xhA-tnHc88.
- Page stays as Library (grid rendered). A danger R5Toast at bottom-right (desktop) / bottom-centre above the dock (mobile), `role="alert"`, message **"Too many requests. Wait a moment and try again."** No action slot.
- Do not disable the whole page; only the action that was rate limited.

### Webhook secret shown once
- Frames: Desktop Light xcSZKEJyky, Mobile Light y0nBvv3pXz, Desktop Dark XyLkKxuuSh, Mobile Dark orDbqm6tYx. Full pattern in settings-public-legal.md.
- Success panel (accent-soft, `role="status"`): **"Copy this signing secret now"**, "It won't be shown again. Store it with your endpoint.", mono code box, outline md **Copy**, primary md **Done**.

## Errors inside a page

### Generic load error (Home)
- Desktop Light ifj9IMpHFB, Mobile Light gicmcrxHDE, Dark bF_f_r44iO / mPaT5XiBcr.
- Page header stays. Centred R5EmptyState in `role="alert"` (margin-top 120px desktop), icon alert.
  - Title: **"Couldn't load your reading activity."**
  - Body: **"Check your connection, then try again."**
  - Action: primary md **Try again** (refresh icon).

### Section load errors (Analytics)
- Desktop Light -b3wgGJhjl, Mobile Light PcNECrqNMl, Dark odx1gPeKYE / UqXNfTGkuB.
- Inline R5Banner tone **danger** in each section, no page replacement:
  - **"Couldn't load your reading time."** (Reading time section)
  - **"Couldn't load your book progress."** (Books section and Book progress table)
- Each banner has an outline sm action **Try again** (refresh icon).

### PDF / EPUB open error
- Desktop Light GUX5lT0VC8, Mobile NkoErX0vr1, EPUB 4kAODezDzw / WHLO1T0OP4 (and Dark twins).
- Top bar (Back to library + title) stays. Centred R5EmptyState, `role="alert"`, icon alert.
  - Title: **"This book didn't open"**
  - Body: **"Couldn't open this PDF."** (EPUB: "Couldn't open this book.")
  - Actions: secondary **Back to library**, primary **Try again**.

### Upload errors
- See library.md (Upload result states). Per-file list with success and error rows, footer **Choose other files** and **Done**.

### Showcase (public shelf) not found
- See settings-public-legal.md: R5EmptyState title "Showcase not found", body "This profile is off, or that username doesn't exist.", primary **Go to Readshelf**.

### Library not found (search with no matches)
- See library.md: R5EmptyState title `No books match "persuasion"` (value from the search), body "Check the spelling, or search by another title or author.", outline **Clear search**.

### Empty states (no content yet)
- Library empty: "Your shelf is empty" with primary lg **Upload your first book**, helper "PDF or EPUB, up to 50 MB per file".
- Analytics empty book list: "No books in your library yet." with primary md **Open library**.
- Home new account: info banner "No reading time yet. Open library to start a book."
- Pattern: R5EmptyState (icon in soft circle, title 16/600, one sentence, one action). No illustration beyond the icon, except the Library empty shelf sketch.

## Loading patterns

- Use **R5Skeleton** only (static, no shimmer required for reduced motion). Shapes: `line` (12px tall text line), `cover` (2:3), `block` (fills box), `circle`. Width via `w`.
- Mark the loading region with `aria-busy="true"`.
- Keep page titles and header text visible; replace only the data areas.
- Examples:
  - Library loading (Desktop Light Fc077tteeI, Dark DM20mHBK40, Mobile wxPR8rbngI / 27l4VI0anV): title stays; subline is a line skeleton (220px); toolbar is one block skeleton (320px); grid of six cover + two line skeletons.
  - Analytics loading (Desktop bA3g-q9kr0 / ur2RlRTwo4; Mobile 27-XFfmPrD / ZuQfvHpKv1): subline shorter, big figures as skeletons, three table row skeletons.
  - Home loading (Desktop coWdt1KMKC / 0NJ5nI3AQC; Mobile 03kpU7ALnk / ob6saXeBEr): totals and heatmap as skeletons. Not re-read in full.
  - Reader loading (PDF 2V_kKo7DgI; EPUB 988JBegpZe): page-shaped block skeleton in the stage.
  - Public shelf loading (QD9XH0kOVP / 0Kt7FEqwrh): profile, filter row and grid as skeletons.
- Button loading: R5Button `state="loading"` (opacity .75, progress cursor) with a label that says what is happening, e.g. "Opening Google…", "Signing out…".

## Button and copy rules across states
- Retry buttons always say **Try again** (owner decision).
- Safe, non-destructive exits are outline; destructive confirms are danger and come last.
- Error copy is plain, sentence case, ends with a full stop, and gives one next step.
- No emoji or unicode symbols as icons; use R5Icon (alert, info, wifi-off, refresh, etc.).

## Open questions (states)
1. Home loading and the reader loading details were summarised from the frame structure. Check those frames before building.
2. The offline banner shows on Library; confirm which other pages show it (e.g. reader, settings).
3. Empty-state illustrations other than Library empty are not drawn; use the R5EmptyState icon only.
