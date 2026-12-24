# Reader (PDF and EPUB)

The reader has its own chrome: no TopBar, no dock on desktop. On mobile the top is R5StatusBar + R5MobileBar and the bottom is a footer dock (not R5Dock).

## Frames

| Screen | PDF desktop Light | PDF mobile Light | EPUB desktop Light | EPUB mobile Light |
|---|---|---|---|---|
| Reading | J7BNmAKsEK | h8qORBNr4E | dPEgjlZrKL | kOCTStJBiP |
| Contents open | Xt32sHowMG | IrLSp1B59g | UfIUhWlget (Contents) | tc1VMnd_fv |
| Display panel | 5FHtljPhO- | 0RfD528Oex | LEwJJFhJkr | 0qYUwmh7yw |
| Search results | CEDACZgR_o | syRnmFrrO8 | -P5FW6MNa- | 1ia-8rJ02v |
| Search, scanned PDF | 6MwdjlfmNq | kkQeIF3bT- | n/a | n/a |
| Sync notice | IyrNOZUGHi | HApj19kItA | n/a | n/a |
| Loading | 2V_kKo7DgI | c504j3quVV | 988JBegpZe | PNj9AiMohj |
| Error | GUX5lT0VC8 | NkoErX0vr1 | 4kAODezDzw | WHLO1T0OP4 |

Themes (EPUB): Sepia desktop DvKBHt9yBe / mobile pqrVJIXuHY; Night desktop _igG1RSe6_ / mobile IPMUf6-aM-.
Dark PDF and EPUB twins: same structure with the dark frame ids (listed in the overview).

## Desktop reader anatomy (1280 x 800, `html, body {height:800px; overflow:hidden}`)

Layout is a column: top bar (56px) / stage (flex 1) / bottom bar (52px). Both bars use `--color-r5-surface` with a 1px border (top bar: bottom border; bottom bar: top border).

### Top bar (56px)
- Left: ghost sm **Back to library** (arrow-left icon).
- Title block (left hairline, padding-left 16px): book title (600) and author (400 muted, 8px gap). Example: "Designing Data-Intensive Applications" + "Martin Kleppmann"; EPUB: "Middlemarch" + "George Eliot".
- Right tool group (gap 4px), all R5IconButton ghost md, in this order:
  1. **Contents** (toc icon). Opens the left outline panel. Active state (variant active) while open.
  2. **Search** (search icon).
  3. **Display** (type icon, "Aa" style). Opens the right Display panel. Active state while open.
  4. **Bookmark** (bookmark icon).
  5. **Notes** (note icon). Opens the annotations side panel.
  6. **Full screen** (maximize icon).

### Stage (pages)
- PDF: two-page spread centred, 12px gap. Each page is 452px x 660px, paper page token, 1px border, radius 2px, soft shadow, serif body 13.5/1.7 justified with hyphens. Running head in mono 11 at 65% opacity ("Chapter 5 · Replication"), section heading in sans 600 15px, page number at the bottom centre (mono 11).
- EPUB: two-page spread, page 452 x 660, Literata 14.5/1.75 justified; running head "Middlemarch · Chapter 20". Body first-line indent 1.5em after the first paragraph.
- Pages scroll or turn with ← → or PageUp/PageDown (copy in Display panel). Fit modes are in the Display panel.

### Bottom bar (52px)
- Left: icon button sm **Previous** (chevron-left).
- Position text in mono 12: "p. 190–191 of 611" (PDF spread). EPUB: "Chapter 20 · 22%".
- Icon button sm **Next** (chevron-right).
- Progress: R5Progress (sm track, accent fill) 320px wide, then the percent (13 muted, "31%").
- Right: save state: check icon + "Saved". Only "Saved" is drawn; "Saving…" and "Not saved" states are inferred from the Doop badge set and are not in any frame. Save state is always visible.

### Display panel (right side, 320px, surface, left hairline)
Frame 5FHtljPhO- (PDF) and LEwJJFhJkr (EPUB). Panel padding 12px 16px, gap 18px:
- Header: **Display** (600) with close (x) icon button sm on the right.
- **Zoom** label (13 muted): zoom-out outline sm icon button, value "100%" (mono 13, min width 48), zoom-in outline sm icon button.
- **Fit** segmented control (R5Tab track): **Fit width**, **Fit page** (active), **Custom**.
- **Mode** segmented: **Scroll**, **Pages** (active).
- **Layout** segmented: **1 page**, **2 pages** (active).
- Checkbox **Dark reading room** (unchecked in the frame).
- **Read / Skim** segmented: **Read** (active), **Skim**. Helper line: "Read — your progress can rise".
- Full-width outline md **Save progress** (save icon). Helper: "Save your exact current place".
- Footer note (12 muted, top hairline): "← → or PageUp PageDown: turn pages" and "F: fullscreen · Esc: exit".
- Behaviour of Read vs Skim is not specified in the frames beyond the helper copy. Confirm with the owner before building the saved-progress rule.

### Contents panel (left side, 320px, surface, right hairline)
Frame Xt32sHowMG (PDF). Header: **Pages and document outline** (600, with close x icon button sm). Outline rows (6px 8px padding, radius 6px): part and chapter titles with the page number in mono 12 on the right. Child rows indented 24px. Current chapter row: accent-soft fill, accent-ink text, 500 weight.
- Example outline (PDF): Part I. Foundations of Data Systems (1); Part II. Distributed Data (145); 5. Replication (151, current); 6. Partitioning (199); 7. Transactions (221); 8. Trouble with Distributed Systems (273); Part III. Derived Data (383).
- Below the outline: a thumbnail strip (3 columns, 118px tall page thumbnails with placeholder lines, mono page numbers 189 to 194; the current page 190 has an accent 2px border).
- EPUB contents (UfIUhWlget / bUwx8FgxjQ): same panel with the book's chapters. Not re-read: check frame.

### Annotations side panel (Notes)
- Opened by the notes icon. Same 320px right panel. Tabs: **All**, **Highlights**, **Bookmarks** (R5Tab, with counts). Items: colour dot + "Highlight with note" label + page number (mono), quoted passage in Literata (left accent bar in the highlight colour), note body, and **Go to passage** / **Edit note** ghost sm buttons. Copy and layout as on the landing preview. Not re-read as a frame: check the Notes state before building.

### Selection toolbar (text selection)
- Not drawn in any frame. Build it from the existing parts: a raised pill (raised layer, radius 999px, shadow) holding four colour swatches (yellow, green, blue, pink, `--color-r5-dot-*`) and the note/highlight actions as R5IconButton ghost sm. Confirm the action set with the owner.
- Highlight fills use `--color-r5-hl-*` tokens, never the accent.

### Themes
- Three book page themes (reader paper theme in Settings > Reading applies to EPUB):
  - **Paper**: page `--color-r5-page-paper`, ink `--color-r5-page-paper-ink`. Bars light.
  - **Sepia**: page `--color-r5-page-sepia`, ink `--color-r5-page-sepia-ink`. Bars light.
  - **Night**: page `--color-r5-page-night`, ink `--color-r5-page-night-ink`. Bars go DARK too (owner decision): the frame sets `<html data-doop-theme="dark">` so the top and bottom bars and the stage use the dark app tokens. Only the page surface shows the night book colours.
- Use `data-doop-theme="dark"` equivalent in the app: switch the app theme tokens for the bars when Night is selected.

### Mobile reader (390 x 844)
- Top: **R5StatusBar bg=surface** (status bar sits on the surface, as the bar below does). Then **R5MobileBar lead=back, title = book title** (e.g. "Designing Data-Intensive Applications", "Middlemarch"); actions slot: one R5IconButton lg ghost with the **Bookmark** icon.
- Stage: one page only (366 x 596, 24px padding), running head, body text 14/1.7 (PDF) or 15/1.72 (EPUB, Night uses night page colours), page number at the bottom.
- Bottom footer dock (surface, top hairline, padding 8px 12px 20px):
  - Row 1: position text (mono 12, "p. 190 of 611" or "Chapter 20 · 22%"), R5Progress that grows to fill, and the **Saved** state (check icon).
  - Row 2: seven R5IconButton lg ghost controls in a row: **Previous** (chevron-left), **Contents** (toc), **Search**, **Display** (type), **Notes** (note), **Full screen** (maximize), **Next** (chevron-right).
- Display, Contents and Search open as R5Sheet (bottom sheet, over scrim) on phone instead of side panels.
- Touch targets 44px (size lg).

## States

### Loading (PDF desktop 2V_kKo7DgI; EPUB 988JBegpZe; mobile c504j3quVV / PNj9AiMohj)
- Same chrome (top bar with the title, bottom bar) but the stage shows a page-shaped R5Skeleton (block shape) and skeleton lines for the title and position text. Static, no shimmer. `aria-busy` on the stage. Not re-read in full; follow this description.

### Error (PDF desktop GUX5lT0VC8; mobile NkoErX0vr1; EPUB 4kAODezDzw / WHLO1T0OP4)
- Top bar stays (Back to library + title).
- Centred R5EmptyState in `role="alert"`, icon alert. Title **"This book didn't open"**. Body **"Couldn't open this PDF."** (EPUB wording follows the same pattern: "Couldn't open this book.").
- Actions: outline / secondary **Back to library** and primary **Try again**. Use "Try again" (owner decision).
- No bottom bar in the error state.

### Sync notice (PDF desktop IyrNOZUGHi; mobile HApj19kItA; dark twins)
- Accent R5Banner placed above the stage (max width 720px, centred, top margin 10px): message **"Newer progress on Safari on iPhone: p. 231. You're at p. 190."** (tone accent). Action slot: outline sm **Jump there** and a ghost icon button **dismiss** (x).
- The frame shows the user choosing **Jump there**; do not auto-jump. (Behaviour inferred from the copy and the R5Banner rule for "newer progress from another device".)

### Search results (PDF CEDACZgR_o; EPUB -P5FW6MNa-; scanned PDF 6MwdjlfmNq)
- Search lives in the top bar (**Search** icon opens a search field). Result list in the left panel or the sheet on mobile. Not re-read in full: check the frame for result row layout.
- Scanned PDF: the search copy notes that the text layer is missing. Check frame 6MwdjlfmNq for the exact notice before building.

## Owner decisions applied here
- Night reader theme: top and bottom bars go dark too.
- Errors use "Try again".
- Log reading is not in the reader frames. The live app keeps the existing Log reading entry, styled to match (place it in the reader only if the live app has it there).

## Open questions (reader)
1. Selection toolbar, annotations panel, EPUB Contents, EPUB Sepia and search result layouts were not re-read in full. Check those frames before building.
2. Scanned-PDF search notice wording: check frame 6MwdjlfmNq.
3. Mobile Display / Contents / Search: built as R5Sheet per the mobile rule; the mobile frames show the panel content but were not re-read.
