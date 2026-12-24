# Landing and auth (signed-out pages)

Signed-out pages have their own light header (no app TopBar, no dock). Dark mode uses the same structure with dark tokens.

## Landing page (`/`)

Frames: Full page Desktop Light NrOKQDrSdg (1280 x 5325), Desktop Dark byy0RTi8p5, Mobile Light rqLzI6w-lG (390 x 5640), Mobile Dark TwT0fADlV2, Mobile menu open Light I6dsQQhncJ / Dark NVgyvq3u-R. (Mobile menu not re-read; see open questions.)

Container: max width 1200px, centred, horizontal padding 40px. Sections separated by a 1px border-top (`--color-r5-border`), section padding 112px vertical.

### Header (sticky-capable, 72px)
- Grid, three columns (1fr / auto / 1fr), padding 0 40px.
- Left: brand. Icon mark 28x28 (accent fill, on-accent icon "library", radius 8px), wordmark "Readshelf" 15px / 600.
- Centre: nav "On this page" with four text links (36px tall, 12px padding, 14px / 500, fg-muted; hover = muted fill and fg): **Reading** (#reading), **Notes** (#notes), **Across devices** (#across-devices), **Analytics** (#analytics).
- Right: icon button ghost md (moon, theme toggle), text button ghost md **Sign in**, secondary md **Start your shelf**.

### Hero
- Two columns: 500px copy / rest preview; gap 64px; vertical centre.
- H1 56px / 1.05 / 600 / -0.035em, three lines: "Your books." / "Your place." / *"Wherever you read."* (line three in Literata italic 400, -0.025em).
- Lead: "Keep your books, notes, and reading progress together. Pick up on another device when you're ready." 18px / 1.6, fg-muted, max 430px.
- Buttons: primary lg **Start your shelf**; ghost lg **See how it works** with chevron-down icon.
- Trust line (13px muted, top hairline): "PDF and EPUB" · "Private by default" · "No ads or feeds".
- Preview (illustrative, decorative): an open book page (ink-blue book board with a stacked page edge, page surface with left gutter shade). Running head mono "CH. 20 · MIDDLEMARCH" and "P. 194 / 880". Passage in Literata 18/1.75 with a yellow highlight. Footer row: accent bookmark icon "Bookmarked", R5Progress sm 22% and mono "22%". Overlaid note card (raised, 272px, radius 12): label "Note" with note icon, "P. 194", body "We get through the day by not noticing everything. Dorothea, alone in Rome, notices too much.", and a yellow dot + "Linked to your yellow highlight". Caption under the preview: "Illustrative preview · Middlemarch, George Eliot".
- Accent ribbon on the page (notched, `clip-path` polygon).

### Continue reading (`#reading`)
- Two columns: 380px copy / card.
- Eyebrow text "Continue reading" (14/500 muted). H2 40px / 1.1 / 600: "Pick up where you stopped." Body: "Readshelf keeps your place in every book: the chapter, the page, how far through you are. Open your library and the book you were reading is waiting at the top." Footnote 13 muted: "PDF and EPUB, up to 50 MB a file and 250 MB in total."
- Card: surface, 1px border, radius 16px, padding 28px 32px 32px. Heading "Jump back in" (16/600) + "Illustrative library" (13 muted). One R5Resume card (Middlemarch, "Chapter 20 · Read 2 hours ago", "22% · p. 194 / 880", Resume button sm). Below: "On your shelf" (14/600) and four R5Book cards in a row (Designing Data-Intensive Applications 31%, Piranesi 88%, Thinking in Systems 12%, The Left Hand of Darkness finished Nov 21).
- NOTE: the owner removed the "Jump back in" cards from the Library page. This landing use is illustrative marketing and is kept here. Confirm with owner (open question).

### Notes and highlights (`#notes`)
- Eyebrow "Notes and highlights". H2: "Your thinking stays next to the line that started it." Right column copy: "Highlight a passage in one of four colours, add a note, bookmark a page. The notes panel keeps them in order, and one tap takes you back to the passage."
- Preview card (two columns: 1fr reader page / 380px notes panel, radius 16px, overflow hidden):
  - Reader page: running head "BOOK IV · MEDITATIONS" and "P. 31 / 212", Literata 19/1.75 text, a green highlight on one sentence, caption "Marcus Aurelius, tr. George Long · illustrative".
  - Notes panel (bg tone): heading "Notes" with close (x) icon button; tabs "All 2", "Highlights 1", "Bookmarks 1"; a note card "Highlight with note" (green dot), quote, note text "The retreat is attention, not a place. Ten quiet minutes before work counts.", ghost sm buttons **Go to passage** and **Edit note**; a bookmark row "Book IV, opening" with "P. 30".

### Across devices (`#across-devices`)
- Two columns (360px / rest). Eyebrow "Across devices". H2: "Leave off at your desk. Carry on from your phone." Body: "Your place, highlights and notes follow your account while you're online. Readshelf runs in the browser on your laptop, tablet or phone, so there's no app to install. When another device is further ahead, it asks before jumping."
- Offline note (wifi-off icon, 13 muted, top hairline): "Reading and saving progress need an internet connection. Readshelf doesn't sync offline."
- Illustration: laptop card (monitor icon "Laptop") with banner accent "You reached p. 195 on your phone." + outline sm **Jump there**; phone frame (smartphone icon "Phone", radius 28px) with "CH. 20 · P. 195", badge success **Saved**, "22%".

### Private by default (`#private`)
- Two columns (1fr / 440px). Left: illustrative Public shelf settings card: title "Public shelf", "Visible at /u/maya · 3 of 13 books shown", badge accent **On**; three book rows with switch on (Middlemarch, Piranesi, The Left Hand of Darkness), one off (Distributed Systems — lecture notes, "Private").
- Right: eyebrow "Private library". H2: "Private by default. Public only when you choose." Two items:
  - "Your uploads stay yours": "Files you upload are stored privately and open only from your account. Nobody else can browse or download them."
  - "A public shelf, one book at a time": "It's off until you turn it on, then you pick each book that appears. Visitors see the cover and your progress. Highlights and notes are never shown."

### Analytics preview (`#analytics`)
- Two columns (1fr / 440px). Eyebrow "Analytics". H2: "Check your analytics." Body: "Reading time from all your devices in one place. See the last 365 days, your streaks and the saved progress in each book. Days follow your timezone."
- Preview card: heading "Reading time" + "Preview with sample data"; four stats (Today 42 min, This week 1 hr 52 min, Current streak 6 days, Longest streak 23 days; label 13 muted, value 28/600 tabular); "Last 365 days" heading; 53-column heatmap (16px cells, 3px gap, accent ramp 0 to 4, today outlined), Mon to Sun labels, Less/More legend.
- The heatmap uses generated sample data only (no real user data on the landing).

### Webhooks line
- Row: icon circle (muted, webhook icon) | "Webhooks, if you build things" (16/600) + "Optional. In Settings, under Integrations." | text: "Send reading events, such as saved progress and new highlights or notes, to an HTTPS endpoint you own. Requests are signed, failed deliveries are retried, and every attempt shows up in a delivery log."

### Closing CTA
- Card (surface, 1px border, radius 16px, padding 88px 40px 80px, centred). Accent ribbon at top centre.
- H2 40px: "Ready for your" + Literata italic "next chapter?"
- Body: "Bring your own PDFs and EPUBs. Your place, highlights and notes will be waiting in your library."
- Primary lg **Start your shelf**. Below: "Already have an account? **Sign in**" (accent link).

### Footer
- Hairline top border. Left: "Readshelf" (600) + "A private reading library." Right links: **Terms**, **Privacy**, **Report** (`/report`).

### Landing copy rules
- No claims of instant or offline sync, encryption, ratings, testimonials or user counts.
- Log reading is not on the landing.

---

## Sign in (R5 auth book)

Frames: Desktop Light tebYhe7qqs, Dark Lo4sFEKnYF, Mobile Light nYm35m7k4y, Mobile Dark hc_UaB2o8T.

### Desktop layout (1280 x 905)
- Top bar (signed-out header): left link **Back to home** (ghost text with arrow-left icon, 14px, min height 44px); right ghost md button **Dark** with moon icon (theme toggle; label "Dark" when in light mode).
- Main: centred, padding 36px 32px 80px. The book container is 960px wide, min-height 600px, two-column grid (1fr / 1fr), surface, 1px border, radius 10px, drop shadow via board edges.
- `R5AuthBook layout=spread` is the first child (decorative): cover board and page edges behind the spread. Container uses `position:relative; isolation:isolate`.
- Accent ribbon: notched ribbon, 20x44, top -1px, right 48px.
- **Left page** ("About Readshelf", aria-label): H2 in Literata 44px / 1.14 / -0.02em, two lines: "A place for / every chapter." Body 16/1.65 muted, max 34ch: "Keep your books, notes, and place together. Pick up on another device when you're ready." Hairline 40px. Bullets (16px):
  - "Your own library."
  - "Notes that stay with the book."
  - "Your place across devices."
  Note 13 muted: "Private by default. Yours to return to." Folio "i" centred in mono 12 at the bottom.
- **Right page** (aria-label "Authentication"):
  - Brand row: 24x24 accent mark with library icon, "Readshelf" 15/600. Hairline below.
  - H1 28/600: **Open your shelf**. Sub 15 muted: "Pick up where you left off."
  - Fields (R5Field size lg, stacked, gap 16px): **Email**, **Password**.
  - Primary lg full width **Sign in**.
  - Separator "or".
  - Outline lg full width **Continue with Google** with the Google logo (18px image).
  - Route line: "New here? **Create an account**" (accent link, min height 44px, hairline above).
  - Footer links 13 muted: **Terms**, **Privacy** (underlined, 44px hit area).
  - Folio "ii" centred in mono 12.

### Sign in: states
- **Wrong password** (c6q9hpViev, 1NFnH2LMNg, 6T8281knZ6): Email prefilled "maya@example.com"; password focus state with dots; under the Sign in button a danger R5Banner (`role=alert`): **"Email or password is incorrect."** No action slot.
- **Opening Google** (v4ufaQoOtE, a-Yz2dskIE, So1LB2hlNc, wfWzsZe0SY): Email and Password fields disabled (empty), Sign in disabled, Google button in loading state with label **"Opening Google…"** (`role=status`).
- **Google cancelled** (xCGOpz47QW, lbpMnBms9J, s_pCxb9Y56, EwsHlk62He): Google button normal, danger R5Banner under it (`role=alert`): **"Google sign-in was cancelled. Try again when you're ready."** Fields empty.
- **Account disabled** (ezcUU1JPcE, P2Jz3054b_, 5vqp1GF0Cz, C2opwZLZHF): Email prefilled, password dots, danger R5Banner under Sign in (`role=alert`): **"This account has been disabled."** Owner decision: NO "Contact support" link. Google button shown normally.

### Sign in mobile (390 x 844)
- Layout "page" (single page, spine on the left, folio "i" bottom-right). The left "About" page is removed on mobile; brand row, H1 "Open your shelf" and the form fill the single page. Buttons size lg (44px). Keep "Back to home" in the top row.

---

## Sign up

Frames: Desktop Light DXRP1hCrCC, Dark mWMc7SudPW, Mobile Light kAvDma8dLt, Mobile Dark cEtqVnEELa.

Same book layout as sign in (spread on desktop, single page on mobile). Right page:
- Brand row (as sign in).
- H1 28/600: **Start your shelf**. Sub 15 muted: "A home for your books and notes."
- Fields (lg, gap 14px): **Name**, **Email**, **Password** (hint "At least 8 characters.").
- Consent checkbox (R5Checkbox, rich label): "I'll only upload files I have the right to store. I agree to the **terms** and have read the **privacy notice**." (links to /terms and /privacy).
- Primary lg full width **Create account**. In the default frame it is DISABLED until the checkbox is ticked.
- Separator "or", outline lg **Continue with Google**.
- Route line: "Already have an account? **Sign in**".
- Footer links Terms / Privacy; folio "ii".

### Google consent (sign up)
Frames: Desktop Light 1O2FdvI6HG, Dark S1RqvR_jP0, Mobile Light iUlUGiQQTY, Mobile Dark L_y7TDKPsU.
- Same sign-up page behind a scrim (`--color-r5-scrim`).
- Dialog md, title **"Before you continue"**, description "Google will create your Readshelf account. Confirm you may store the files you upload."
- Body: bordered block (radius 10px, padding 14px 16px) with the same consent checkbox and copy as sign up.
- Footer: outline md **Cancel**, primary md **Agree and continue** (disabled until the checkbox is ticked).
- Mobile: same content as an R5Sheet (bottom sheet) with full-width buttons.

## Auth copy and button rules
- Buttons: "Sign in", "Create account", "Continue with Google", "Agree and continue", "Cancel", "Opening Google…".
- Error copy (exact): "Email or password is incorrect." · "Google sign-in was cancelled. Try again when you're ready." · "This account has been disabled."
- Do not add a support or contact link to the disabled-account message.
- Sample user for mockups: Maya Raman, maya@example.com.

---

## Open questions (signed-out)
1. Landing keeps an illustrative "Jump back in" card (R5Resume + four R5Books). Owner removed these from Library only. Confirm the landing keeps them.
2. Landing mobile menu (I6dsQQhncJ / NVgyvq3u-R) and landing mobile full page were not re-read in this pass. Check the frame before building the mobile menu sheet.
