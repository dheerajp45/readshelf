# Library (desktop and mobile)

Frames (page AbMHxP1TKE). Desktop Light is the reference; Dark and Mobile use the same structure with tokens switched or the mobile rules below.

| Screen | Desktop Light | Mobile Light |
|---|---|---|
| Grid (default) | 53QEKdPMQq | Rmd8LQuy7y |
| List | S0CKljw1Vq | ZSUqv3Wl3k |
| Book actions menu | _CNdxDRHZz | ER_ff4LTha |
| Search results ("mar") | oFVG-1_LT2 | piuCgCRAWM |
| No results ("persuasion") | jUpdKbfDpL | CTKEfF4Fzm |
| Empty shelf | WQ289a2ppk | irnp0kzLrm |
| Loading | Fc077tteeI | wxPR8rbngI |
| Unverified email | y6rWzPcIdP | uiPWGTn3Vj |
| Edit details (dialog) | PEVBGT2DK4 | oR0OtPuVqy |
| Delete confirm (dialog) | woynOY7Jpu | -DXPNj6VsE |
| Upload, choose files | PmKXNmuKKK | StStsZB0wT |

Dark twins: same ids in the Dark columns of the overview (Desktop Dark / Mobile Dark). Mobile Dark and Light differ only in tokens.

Also see upload and states screens in the Upload area (frames at x 36000 and 40000); not re-read in this pass, see 00-index.md.

## Desktop layout (all states)

- Desktop app shell: R5TopBar (active = library, theme = moon) on the paper ground, then `<main>` white panel: margin 0 8px 8px, 1px border, radius 12px, padding 32px 40px 48px, min-height 728px.
- **Header row** (flex, space-between): left = H1 "Library" (28px / 600 / -0.025em) and a subline "13 books · 37.4 MB of 250 MB used" (14px muted, tabular numbers). Right = primary button "Upload book" (icon upload, md).
- **Toolbar row** (margin-top 40px, flex, gap 12px, align centre):
  1. Search field, 320px wide, R5Field size md, placeholder "Search books by title or author", leading search icon.
  2. Segmented filter tabs (track: inline-flex, padding 3px, gap 2px, muted fill, radius 9px). Items with counts: "All 13" (active), "Reading 6", "Not started 4", "Finished 3".
  3. Flex spacer.
  4. Sort button: outline md, label "Last read", updown icon.
  5. View toggle: two R5IconButton sm squares in a track: grid (active) and list. Both are kept.
- **Grid**: 6 columns, column gap 24px, row gap 32px, margin-top 24px. Each item is an R5Book.
- **List view**: bordered container (1px border, radius lg, overflow hidden). Header row 36px, xs medium muted: Title, Format, Progress, Last read, (blank). Rows 68px, hairline top border. Columns: title block (32x48 cover thumb with typographic tint, title 14/500 one line, author 13 muted), format (13 muted, e.g. "EPUB", "PDF · 611 pages", "PDF · 64 pages"), progress (sm accent R5Progress + 12px percent, or R5Badge for finished/not started), last read (13 muted: "2 hours ago", "Yesterday", "Dec 20", "—" for not started), more button (ghost sm icon-only, more-v).
- Note the list rows show the cover thumbnail with tint classes and no uploaded image in the mockups.

### Grid card (R5Book)
- Title, author, status line as described in design-system.md. Statuses: reading (accent bar + %), not started (badge "Not started"), finished (badge "Finished" with date shown in the status line, e.g. "Nov 21").
- More button always visible (more-v), top-right of title row.

### Book actions menu (desktop)
- Opens from a card's more button as an R5Menu (raised, radius 10px, shadow), anchored under the button, width ~220px.
- Items in order: "Read" (book-open icon, hover state shown in the frame), "Edit details" (pencil), "Download file" (download), separator, "Delete" (trash, tone danger).
- Mobile sheet version uses the same items at size lg in an R5Sheet.

## Search results

- Search field gets focus state (accent ring) with the typed value "mar"; a clear control "Clear search" (ghost md) sits to the right of the field.
- Results heading: "Search results" (16/600) + "3 titles" (13 muted), margin-top 32px.
- Grid below shows only matching books (3 cards: Middlemarch, Designing Data-Intensive Applications, Meditations).
- Filter tabs and sort stay in the toolbar row.

## No results

- Field value "persuasion". Grid replaced by an R5EmptyState, margin-top 96px, centred.
- Icon: search. Title: `No books match "persuasion"`. Body: "Check the spelling, or search by another title or author." Action: outline md "Clear search".

## Empty (no books at all)

- Header subline changes to "0 books · 0 MB of 250 MB used".
- Centred composition, margin-top 88px: a decorative shelf illustration (three spine blocks, one paper book with an accent ribbon, all CSS) on a 2px border-strong baseline. Keep it simple; decorative only.
- R5EmptyState: title "Your shelf is empty". Body "Add your first book to start reading, highlighting passages, and keeping notes across your devices." Action: primary lg "Upload your first book" (upload icon).
- Below the action, 13px muted: "PDF or EPUB, up to 50 MB per file".
- No toolbar, no tabs, no grid in this state.

## Loading

- Header: H1 "Library" stays; subline replaced with a skeleton line 220px wide.
- Toolbar: one skeleton block (320px wide) where search sits.
- Grid: 6 placeholder items, each cover skeleton (shape cover) + two line skeletons (80%/50%, 90%/60%, 60%/40%, varied widths). `aria-busy="true"` on main.
- Static, no shimmer required (reduced-motion safe).

## Unverified email

- Upload button is disabled (R5Button state disabled, primary style faded to muted).
- Under the header, a line with info icon (muted): "Sign in again with a Google-verified email to upload books." Use this as a warning banner or inline note; the frame uses the plain line. Do not add a link.
- Rest of the page (search, grid) works normally; the grid is read-only in this state for uploads only.

## Upload dialog (choose files)

- Opened from "Upload book". Dialog md (480px), raised, radius 16px, over scrim.
- Title "Upload books". Description: "PDF or EPUB, up to 50 MB each. 212.6 MB of 250 MB remaining".
- Body: dashed drop zone (1.5px dashed border-strong, radius 12px, surface fill, padding 32px 16px): circle icon (accent-soft, accent-ink, upload icon 44px), text "Drop PDF or EPUB files here" (16/500), outline sm "Browse files".
- Under the zone, 13 muted: "You can add a cover after the upload, in Edit details."
- Checkbox: "I own these files or have the right to store them. They stay private to my account. A valid complaint may remove a file; we'll email the address on this account." (The label can contain text only; no link in frame.)
- Footer: outline "Cancel" first, then primary "Upload" (currently disabled until the checkbox is ticked and a file is chosen).

## Edit details dialog

- Dialog md. Title "Edit details". Description "Change how this book appears in your library."
- Body:
  - Cover row: a typographic cover preview (80x120, tint and serif title, author line; uses the book's tint) on the left, and on the right a "Cover" label (13/500), outline sm button "Upload cover" (upload icon), and helper text (13 muted, 1.45 line height): "JPG or PNG, up to 5 MB. Without one, we show the title and author."
  - Field "Title" (focus state in frame, value "Middlemarch"), Field "Author" (value "George Eliot").
- Footer: outline "Cancel", primary "Save".
- Owner decision: book covers are user uploads with the typographic default; "Upload cover" lives here.

## Delete confirm

- Dialog sm (400px). Title "Delete this book?". Description: `"Middlemarch" and its file will be removed, along with your progress, highlights, notes and bookmarks.`
- Footer: outline "Keep it", then danger "Delete book". No body slot.
- Keep it (not "Cancel") is the safe action label here.

## Deleted toast

- Toast after successful delete (frame hQhNI-EE8c / tMXCibkovq; not re-read): success toast bottom-right on desktop, bottom-centre above dock on mobile. Copy pattern: "[Title] deleted." Action only if undo exists (not in spec, so none).

## Sort options and filters

- Filters: All, Reading, Not started, Finished (with counts).
- Sort: one control labelled "Last read" (outline button with updown icon). The menu of sort options is not drawn in any frame. OPEN QUESTION: the owner kept "Library sort", but the options and their exact labels are not in Doop. Proposed default for the build: "Last read", "Title", "Author", "Date added". Confirm with owner.

## Mobile

- Frames at 390x844. Tab screen: R5StatusBar (chrome, do not build), large title "Library" (28/600), in-page header with the Upload control (as an R5IconButton or a compact Upload button; Upload is the one primary action), search field full width, filter chips (R5Chip) in a horizontal scrolling row, grid of 2 or 3 columns (Rmd8LQuy7y shows the grid), R5Dock at the bottom (active = library).
- Keep 96px bottom padding so content is not hidden under the dock.
- Book actions open as R5Sheet over scrim, items at size lg (44px).
- Upload, edit and delete flows are R5Sheet or full screens on mobile; buttons are size lg.
- Mobile list view (ZSUqv3Wl3k): rows show title, author, format and progress; the status uses R5Badge.
- Dark mobile frames: same layout, dark tokens.

## Upload result states (dialog)

- **Errors** (frame laJjMzVckZ, Desktop Light; Mobile qJqVD6DECF): dialog md titled "1 of 3 books added", description "PDF or EPUB, up to 50 MB each. 211.4 MB of 250 MB remaining". Body is a per-file list (hairline between rows, 12px padding):
  - success row: check icon in success colour, file name "Walden.epub" (14/500), "Added to your library" (13, success colour).
  - error row: alert icon in danger colour, "Reading list.docx", "Not added. Only PDF and EPUB files can be uploaded."
  - error row: alert icon, "Atlas of rivers.pdf", "Not added. This file is 72 MB; the limit is 50 MB."
  - Footer: outline "Choose other files", primary "Done".
- **Storage full** (frame 1L2EQIplG-): title "Upload books", description "PDF or EPUB, up to 50 MB each. 0 MB of 250 MB remaining". Body: R5Banner tone danger, "Your library storage is full. Delete a book you no longer need to make room." Below: R5Progress md tone danger at 100%, caption "250 MB of 250 MB used" (13 muted). Footer: outline "Close" only. The header subline reads "13 books · 250 MB of 250 MB used".
- **Upload in progress** (frames _8xk1k1Hhz / DosSY2Fy8p), **Uploads paused** (-AwyJFON-x) and **Choose files on mobile** (StStsZB0wT): same dialog pattern as above; progress uses R5Progress md. Not re-read in this pass; check the frame before building these.
- **Deleted toast** (hQhNI-EE8c, desktop): after deleting, the header reads "12 books · 36.3 MB of 250 MB used" and a success toast sits bottom-right (position absolute, right 32px, bottom 32px) with message `Deleted "Middlemarch".` and no action.

## Owner decisions applied here

- Filter tabs: KEPT.
- Sort ("Last read"): KEPT.
- "Jump back in" cards: REMOVED from Library (not on the page).
- Book covers: typographic default (title and author on tint) unless the user uploads a cover. "Upload cover" in Edit details.
- Error and retry copy: "Try again" (see states.md).
