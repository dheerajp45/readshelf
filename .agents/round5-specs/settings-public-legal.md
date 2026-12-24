# Settings, public shelf, legal

## Settings

Frames:
- Desktop Light, all sections (scroll document, 1280 x 3650): 3At5vomUwX. Dark: r8KUVNlXBo.
- Dialogs and states (desktop Light / Dark): Change password Sn5BH5zHwA / TnX1h_6z-x; Add webhook inline form TA2GgKaKpj / eK-0SlUdEv; Delete account 7BhLXfniUH / WfS6kzh3BV; Signing out a device CuQalmSxCq / LAbzusbKsn; Webhook secret shown once xcSZKEJyky / XyLkKxuuSh.
- Mobile: Index jGoYezNOkI, Account 1rC1tNJQHR, Reading I7BkNd86oD, Analytics O6FQ14K8iN, Appearance 8zQ_7D-GlQ, Devices NYoe6Qgspd, Integrations dsbbsou4fV, Danger zone clq0ardFnO, Public shelf KgxpQObGAx, Change password vPqjaHlLeG, Add webhook cJn3ie7aiy, Delete account SMT7Dl1tXr, Signing out a device ByScwJgo7b (Dark twins in the Dark columns).

### Desktop layout (all sections)
- R5TopBar (active = settings, theme moon). White main panel (padding 32px 40px 64px).
- Header: H1 **Settings** (28/600). Subline (14 muted): "Make Readshelf feel right for you."
- Two columns, 64px gap, margin-top 40px:
  - **Left nav** (192px, sticky top 32px): items 36px tall, 12px padding, 14/500. Idle = fg-muted. Active = muted fill, fg text, 3px accent tick on the left edge. Order: **Account**, **Reading**, **Analytics**, **Appearance**, **Devices**, **Integrations**, hairline, **Danger zone**.
  - **Content** (max width 720px, sections separated by 56px). Section H2 (16/600). Lead (14 muted, 60ch). Rows use R5SettingsRow.

### Account
- Lead: "Your identity, profile name, and private-by-default shelf visibility."
- Rows:
  - **Display name**: "Maya Raman" (value text). Description "Shown on your reading profile and optional public shelf."
  - **Email**: "maya@example.com". Description "Verified. Uploads are enabled."
  - **Member since**: "Mar 4, 2026" (muted value).
  - **Storage** (no bottom edge): accent R5Progress md at 15%, caption "37.4 MB of 250 MB used". Description "13 books on your shelf. Up to 50 MB per file."
- Sub-group **Sign-in methods** (H3 16? 14/600; lead 13 muted: "Use email and password, Google, or both — same shelf either way."):
  - **Google**: Google logo + success badge **Connected**. Description "Connected. You can sign in with Google or email and password once a password is set."
  - **Set password** (no bottom edge): outline sm button **Set password** (lock icon). Description "Add a password so you can sign in with email as well as Google. Sign in again first if you have been idle."
- Sub-group **Public shelf** (lead: "Your shelf is private unless you turn this on. Sharing shows only the books you choose, their covers, and reading progress. Notes and highlights stay private."):
  - **Public shelf** switch (on in frame). Description "Off by default. When off, your profile and every book stay private."
  - **Share reading activity** switch (on). Description "Share reading time, streaks, and the activity calendar on your public shelf. Private-book activity stays anonymous. Completed-book and saved-progress analytics remain private."
  - **Shelf address** (stack layout): field "value maya", **Save address** (outline md, disabled until edited), then a mono code box `readshelf.app/u/maya` with **Copy** (copy icon) and **Open** (globe icon) outline md. Description "Lowercase letters, numbers, and underscores. This is the name in your public link."
  - **Books on the public shelf** (stack layout, no bottom edge): a bordered list of checkboxes, each with title (500) and "Author · %" line: Middlemarch (ticked), Piranesi (ticked), The Left Hand of Darkness (ticked), Designing Data-Intensive Applications (not ticked), Distributed Systems — lecture notes (not ticked). Footer strip (bg tint): note "Only books you tick here appear in public." and ghost sm **Show all 13 books** (chevron-down). Description "Tick a book to show its cover and reading progress publicly."

### Reading
- Lead: "Defaults used when a reflowable book opens. Changes you make inside a book apply immediately and are remembered for that book, overriding these defaults. Fixed-page PDFs keep their own layout and zoom."
- Rows (segmented controls = R5Tab track):
  - **Reader paper theme**: Paper (active), Sepia, Night. Description "The page surface inside the reading room."
  - **Default font size**: Small, Medium (active), Large, Extra large. Description "Base text scale for reflowable EPUB chapters."
  - **Line spacing** (no bottom edge): Compact, Balanced (active), Relaxed. Description "Vertical rhythm between lines of prose."
- Preview card (bg tint, 1px border, radius 12px): caption "Reflowable preview" and mono "Paper · Medium · Balanced"; a paper page sample in Literata 17/1.65 with a yellow highlight on one clause. Note: "Applies to reflowable EPUB books. Fixed-page PDFs keep their original typography and use their own zoom controls."
- Note under the card: "Used whenever a reflowable book opens."
- NOTE: this is the book paper theme. The app theme lives under Appearance.

### Analytics (settings)
- Lead: "Your timezone determines reading days, weekly totals, and streaks."
- Rows:
  - **Reading timezone**: outline md button "Asia/Kolkata (detected)" with updown icon. Description "Changing it regroups past reading by local midnight."
  - **Private analytics** (no bottom edge): text link **View analytics** with arrow-right, accent. Description "Completed-book and saved-progress analytics are private to your account."

### Appearance
- Lead: "The app theme for your library, notes, and settings. Your book reading paper is configured separately under Reading."
- Row **Theme** (segmented): **Light**, **Dark**, **Match system** (active). Description "Saved on this browser and applied immediately."
- Note: "App appearance and your book paper theme are separate preferences."

### Devices
- Lead: "Browsers and devices signed in to your Readshelf account."
- Rows:
  - **Chrome on macOS**: accent badge **This browser**. Description "Last active Dec 23, 2026. You can't sign out this browser here."
  - **Safari on iPhone**: outline sm **Sign out device** (logout icon). Description "Last active Dec 22, 2026".
  - **Firefox on Windows** (no bottom edge): outline sm **Sign out device**. Description "Last active Dec 3, 2026".
- Note: "Install Readshelf: in Chrome or Edge, choose Install app or Add to Home screen; on iPhone or iPad, use Share, then Add to Home Screen. Book files still need the network — books aren't stored offline."
- **Signing out a device** state: the Safari row button shows "Signing out…" (outline sm, loading, refresh icon) while the request runs.

### Integrations
- Lead: "Optional outgoing event delivery for your personal tools. Personal API keys are not part of this release."
- Card row: webhook icon tile (36px, muted), title **Webhooks** with "For developers" (xs muted), description "Send highlight, bookmark, note, progress, and reading-session events to your own HTTPS endpoint.", chevron-down.
- **Add webhook (inline form)** (expanded in place, under the card header; no modal):
  - H3 **Add a webhook endpoint**; hint "The HTTPS address on your server that receives JSON POST requests."
  - Field **Endpoint URL** (focus state in frame), placeholder/value `https://example.com/hooks/readshelf`, max width 512px.
  - Fieldset legend **Events to send**, two-column grid of R5Checkbox items (mono 12 labels): progress.updated (ticked), offline_log.created (ticked), highlight.created (ticked), highlight.updated, highlight.deleted, bookmark.created, bookmark.updated, bookmark.deleted, note.created (ticked), note.updated, note.deleted, session.started, session.ended.
  - Footer row: left note "Deliveries are signed with HMAC-SHA256. The signing secret is shown once after you save." Right: outline md **Cancel**, primary md **Save webhook**.
  - Below the form: "No webhook endpoints configured yet." (muted) when the list is empty.
- **Webhook secret shown once** state (frame xcSZKEJyky): success panel (accent-soft fill) with `role="status"`: title **"Copy this signing secret now"** (16/600), body "It won't be shown again. Store it with your endpoint.", a mono code box with the secret (`whsec_…`, 1px border-strong), outline md **Copy** (copy icon), then primary md **Done** (right). Below, the endpoint row: mono URL, "Enabled · 4 events · added Dec 23, 2026", outline sm **Send test**, ghost sm **Remove** (trash icon).
- Footer note: "Deliveries are signed with HMAC-SHA256."
- Secrets are shown in mono (font-r5-mono) per the design rules.

### Danger zone
- Section with a top hairline and 32px top padding.
- Row **Delete account** (no bottom edge): description "Permanently deletes your account, uploaded books, reading progress, highlights, bookmarks, notes, devices, and webhooks." Danger sm button **Delete account** (trash icon).

### Dialogs
- **Change password** (sm dialog, title **Change password**, description "Changing it signs out your other devices."). Body: fields **Current password**, **New password**, **Confirm new password** (error state, hint **"Passwords do not match."**). Footer: outline **Cancel**, primary **Change password**.
- In Settings > Account > Sign-in methods, the Password row shows the password action as **Change password** (outline sm, lock icon). Description "Change the password used with your email address." (Frame variant of the sign-in methods block.)
- **Delete account** (md dialog, title **"Delete your account?"**, description: "This permanently deletes your Readshelf account, every uploaded book file, your reading progress, device sessions, webhooks, highlights, bookmarks, and notes. You will be signed out on all devices. This cannot be undone."). Body: "Account: maya@example.com", then fields **Type your account email to confirm** (prefilled in frame) and **Account password**. Footer: outline **Keep my account**, danger **Delete everything**. Frame shows both enabled; the typed-email check is a build decision (not drawn).

### Mobile settings
- Index (jGoYezNOkI): R5MobileBar lead none, title "Settings", then a grouped list of section rows (Account, Reading, Analytics, Appearance, Devices, Integrations, Danger zone) with chevron-right. R5Dock (active settings).
- Section sub-screens: R5MobileBar lead back, title = section name, rows use R5SettingsRow layout stack where the control is wide (segmented controls, shelf address, book list). Buttons size lg.
- Dialogs on phone are R5Sheet (bottom sheet) or full-screen pages, with lg buttons stacked or side by side.
- Mobile section frames were not re-read in this pass: check the frame before building the stacked layouts.

---

## Public shelf (`/u/<username>`)

Frames: Showcase desktop Light H2nNEVGK6p (1280 x 1234), Dark tKffabStOu; Mobile Light oqtqagr9r7 (390 x 2043), Dark FIHz3qf77B. Not found: cA4GspdImW / 2cX6Co5PSX (and Dark). Loading: QD9XH0kOVP / 0Kt7FEqwrh (and Dark). Settings public shelf preview: KgxpQObGAx (mobile).

### Layout (signed-out, public)
- Light header (signed-out header, 72px, max width 1200, padding 0 40px): brand mark + "Readshelf" link; right: moon icon ghost button (theme), ghost **Sign in**, secondary **Start your shelf**.
- Main (max 1200px, padding 40px 40px 80px):
  - Profile: avatar (lg, initials **MR**, accent-soft) + H1 **Maya Raman** (Literata 28/500) and handle "@maya" (14 muted).
  - Stats and filter row (margin-top 28px, bottom hairline): text "3 books · 1 finished · 2 in progress" (14 muted) and a segmented filter (group label "Filter books by reading status"): **All** 3 (active), **In progress** 2, **Finished** 1.
  - Shelf grid: 6 columns, gap 28px, margin-top 32px. Shows only the books the owner ticked, as R5Book (no more button, class `shelf`).
  - **Reading activity** section (margin-top 56px, top hairline, padding-top 32px): H2 in Literata 20/500 "Reading activity". Lead (14 muted): "Dates and minutes only, in Asia/Kolkata. Private books are grouped without titles." Heatmap (13px cells, accent ramp, month labels) on the left; detail on the right with a left hairline: day heading "Dec 23, 2026", rows "Middlemarch 30 min" and "Private books 12 min".
  - **Shared from Readshelf** card (surface, 1px border, radius 12px, padding 24px 28px, flex between): title **Shared from Readshelf** (16/600), text "A private library for your PDFs and EPUBs. Notes and files stay off this page." and primary lg **Start your shelf**.
- Footer: brand line "Readshelf · A private reading library." and links **Terms**, **Privacy**, **Report content**.

### Rules
- Only books the owner ticks appear. Highlights, notes, files are never shown. Progress is shown as percent.
- No "Jump back in" here.
- Public pages show no app TopBar and no dock.

### States
- **Not found** (cA4GspdImW / 2cX6Co5PSX): centred R5EmptyState (book-open icon) with title **"Showcase not found"**, body "This profile is off, or that username doesn't exist.", and primary md **Go to Readshelf**. Public header and footer stay.
- **Loading**: header stays; profile line, filter row and shelf grid replaced with R5Skeleton (cover shapes, line shapes), static.

---

## Legal (Terms, Privacy, Report content)

Frames (desktop 1280 wide, mobile 390 wide):
- Terms: LgkD1bFblp (Desktop Light, 1535 tall), d7v8qa4xkc (Mobile Light, 2262); Dark vfkYwnkr7u / ZzIA-oYDPH.
- Privacy: VrII9fyV7C (Desktop Light, 1578 tall), QoByRHgJ4_ (Mobile Light, 2187); Dark 227yjsuTOM / RBKltZsjeU.
- Report content: GRG2DUmnqH (Desktop Light, 1203 tall), gvGkUZdK7p (Mobile Light, 1671); Dark rwyOJieJmR / MCEdT1OY3a.

### Layout (all three)
- Signed-out light header (same as public shelf). Main max 920px centred, padding 32px 0 96px.
- **Segmented tabs** at the top (R5Tab track): **Terms of use**, **Privacy**, **Report content**. The active tab is the page you are on.
- Content grid (desktop): left rail 220px sticky, right article max 640px, gap 60px.
  - Left rail: "On this page" label (13/500) and anchor links (14 muted, 2px left border; current item accent border + fg + 500).
  - Article: H1 in Literata 40/500 (title), an intro paragraph (16 muted) with a hairline under it, then sections (H2 in Literata 20/500, body 16/1.7, 40px between sections).
- Footer: brand line + **Terms**, **Privacy**, **Report content**.

### Privacy (copy headings)
- Title **Privacy**. Intro: "What Readshelf stores to run your library, what stays private, and how deletion works."
- Rail and section headings: **What we store**, **How we use it**, **Google sign-in**, **Cookies and sessions**, **What can be public**, **Retention and deletion**, **Contact**.
- Body text is in the frame (use it as final copy; legal text is owned by the product owner). Key lines: Google sign-in requests basic profile and email, not Gmail access; passwords are stored as a hash; sign-in uses an HTTP-only session cookie; only opted-in books and display name/username appear publicly; deletion in Settings.
- Contact line links to **Report content** until a dedicated address is published.

### Terms and Report content
- Frames contain full legal copy and headings. Read the frame text before publishing; not summarised here. Tab labels and footer labels are as above.

## Public and legal open questions
1. Report content and Terms full copy: not summarised; take the text from the frames when building.
2. Settings mobile section frames and the public shelf mobile frames were not re-read in this pass.
