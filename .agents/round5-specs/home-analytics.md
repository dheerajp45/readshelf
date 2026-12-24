# Home and Analytics

Both pages sit in the signed-in desktop shell (R5TopBar, active = home or analytics, theme moon; white main panel, margin 0 8px 8px, radius 12px, padding 32px 40px 48px). Mobile uses R5StatusBar (mockup chrome only) and R5Dock (active = home or analytics) at the bottom, 96px bottom padding on scroll content. See shell.md.

Timezone: all dates and days follow the account timezone, shown as "Asia/Kolkata" in copy.

---

## Home

| Screen | Desktop Light | Mobile Light |
|---|---|---|
| Default | 23VhVUYiL3 | v1eYvby9Xq |
| Day selected (Dec 15) | kM5v_FKlc1 | a77Cs8qRKI |
| New account | epoZOyMG8p | CnWvaGtM6M |
| Loading | coWdt1KMKC | 03kpU7ALnk |
| Error | ifj9IMpHFB | gicmcrxHDE |

Dark twins: same ids in the Dark columns of the frame list (Home Desktop Dark DoeGV--Szy, Mobile Dark YI4aUV8gzL, etc.).

### Default (desktop)
- **Header row** (flex, space-between, top aligned):
  - Left: H1 **Home** (28/600, -0.025em). Subline (14 muted): "Your reading time across devices, in Asia/Kolkata."
  - Right: outline md button **View analytics** (chart icon, goes to Analytics) and ghost md **Open library** (library icon, goes to Library).
- **Totals strip** (margin-top 32px, top and bottom hairline, padding 20px 0; 5 columns with a 1px vertical divider between the first three and the last two; column gap 32px):
  - Label (13 muted) / value (28/600, tabular numbers, line-height 1.1):
    - **Today**: 42 min
    - **This week**: 1 hr 52 min, hint (12 muted) "Monday–Sunday"
    - **All time**: 126 hr
    - divider
    - **Current streak**: 6 days
    - **Longest streak**: 23 days
- **Heatmap section** (margin-top 40px):
  - Heading row: left H2 **Last 365 days** (16/600) and subline (13 muted) "Select a day for a per-book breakdown."; right a date field (R5Field md, width 200px, label "Choose a day", calendar icon, value like "Dec 23, 2026").
  - Grid: 7 weekday labels (Mon to Sun, 11px muted) on the left; cells 17px square, 4px gap, radius 3px; month labels above columns (11px muted). Week starts Monday.
  - Cell ramp: empty = muted; levels 1 to 4 = accent at 28%, 52%, 76%, 100% mixed into muted. Level thresholds: under 15 min, 15 to 45, 45 min to 2 hr, 2 hr or more.
  - Today: 2px inset ring in fg. Selected day: 2px ring in surface + 2px accent ring (outer). Hover shows a tooltip (raised, radius 8px) with the date and minutes, e.g. "Dec 23, 2026: 42 minutes". Scrolls to the latest week on load.
  - Legend row below: "Less" + 5 swatches + "More"; "Today" swatch; "Selected" swatch.
- **Day detail** (margin-top 40px, max width 640px):
  - Header row with bottom hairline: H2 "Wednesday, Dec 23, 2026" (16/600) + accent R5Badge "Today" (only for today) on the left; right: total "42 min" (14/600, tabular).
  - List rows (hairline between, 14px padding): book title (14/500) + author (13 muted) on the left; minutes on the right (14/500) with a subline "In browser" or split "20 min in browser · 12 min on paper" (only when paper reading is logged).

### Day selected (desktop)
- Same layout. Date field shows the chosen date ("Dec 15, 2026"). Selected cell gets the selected ring. Day detail heading is "Tuesday, Dec 15, 2026" with total "48 min" and no Today badge. Rows: Middlemarch (32 min, "20 min in browser · 12 min on paper"), Thinking in Systems (16 min, "In browser"), Atomic Habits ("Less than 1 min", "In browser").

### New account (desktop)
- Info banner (R5Banner tone info, no action) under the header: "No reading time yet. Open library to start a book."
- Header buttons: **View analytics** outline md, **Open library** primary md (primary because it is the one next step).
- Totals show 0 min, 0 min, 0 min, 0 days, 0 days.
- Heatmap subline changes to "Days you read will fill in here." Grid is all empty cells; aria-label "No reading in the last 365 days". No day list.

### Loading (desktop)
- Totals and heatmap areas use R5Skeleton (line and block shapes, static). Header title stays visible. Not re-read in this pass; follow the pattern in states.md.

### Error (desktop)
- Header keeps the title and subline; only **Open library** ghost md shows at the right.
- Centred R5EmptyState inside `role="alert"`, margin-top 120px. Icon: alert. Title: **"Couldn't load your reading activity."** Body: "Check your connection, then try again." Action: primary md **Try again** (refresh icon).

### Mobile (390 x 844)
- R5StatusBar (chrome), then a title block: H1 "Home" 28/600 with the 14px subline at 16px side padding.
- Totals: compact card (surface, 1px border, radius 12px) in a 6-column grid. Today, This week, All time span 2 columns each; Current streak and Longest streak span 3 each. Values 17/600, labels 12 muted.
- Heatmap: "Last 365 days" heading with "Tap a day for details." and a **Choose a day** lg outline button (calendar icon) on the right instead of the date field. Cells 24px, 4px gap, scrolled to the end on load. Legend row: Less..More, Today, and the hint "Swipe for earlier" (12 muted).
- Day detail: heading with total, list rows at 15px titles.
- R5Dock at the bottom (active = home).
- Mobile header buttons are not drawn: the bottom dock handles navigation. Keep **Open library** reachable from the page or dock.
- Mobile error and new account follow the same copy with the mobile banner/empty state layout.

---

## Analytics

| Screen | Desktop Light | Mobile Light |
|---|---|---|
| Default | woHH_3j3DP | 8ajSWY-fWU |
| Selected day + missing totals | ZujnG3KA2q | ngQJk8od9z |
| Empty | PTozFtBfEK | mOs39qlmNP |
| Error | -b3wgGJhjl | PcNECrqNMl |
| Loading | bA3g-q9kr0 | 27-XFfmPrD |

Dark twins: same pattern in the Dark columns.

### Default (desktop)
- Header block (max width 680px): H1 **Analytics** (28/600). Subline (14 muted, 1.55 line height): "Reading days follow your account timezone, Asia/Kolkata. Completed books and saved book progress are private to you."
- **Summary block** (margin-top 36px; top and bottom hairlines; padding 28px 0 30px; grid 1fr / 1px divider / 360px; column gap 48px):
  - **Reading time** section: H2 (14/600). Label "All time" (13 muted) and value **126 hr** (40/600, -0.03em). Row of four stats below (margin-top 28px): **Today** 42 min, **This week** 1 hr 52 min (hint "Monday–Sunday"), **Current streak** 6 days, **Longest streak** 23 days. Labels 13 muted, values 20/600. Each separated by a 1px divider.
  - Divider.
  - **Books** section: H2 (14/600). Label "Books complete" and value **3 books** (40/600). Then "Saved PDF progress" (13 muted) and value **245 of 915 pages** (20/600), an accent R5Progress md at 27%, and hint "Across 3 PDFs" (12 muted).
- **Heatmap section** (margin-top 44px): heading block with H2 **Last 365 days** (14/600) and subline "Select a day for a per-book breakdown." (13 muted); date field "Choose a day" (width 200px, value e.g. "Dec 23, 2026").
  - Grid: weekday labels left; 17px cells, 3px gap, radius 3px. Month labels above. Same colour ramp as Home. Today: 2px inset ring. Selected: 2px outline in fg with 1px offset.
  - Legend row: "Less" + swatches + "More"; "Today" swatch; legend text "Less than 15 min · 15–45 min · 45 min–2 hr · 2 hr or more".
- **Day detail** (margin-top 28px, max 640px): H3 with the day name (14/600), list rows with book title + author on the left, minutes on the right; sub-line "18 min in browser · 12 min on paper" when split.
- **Book progress** (margin-top 48px): H2 **Book progress** (14/600). Explanation (13 muted, max 620px): "Progress reflects your saved place. It does not count every page visited or reread. Saving an earlier place or deleting a book can reduce these totals."
  - Table built from CSS grid rows (columns: Book 1fr, Format 96px, Progress 220px, Saved place 200px, action 112px; column gap 24px). Header row: Book, Format, Progress, Saved place (xs, muted, hairline below).
  - Rows (13px vertical padding, hairline between):
    - Title (14/500) + author (13 muted).
    - Format in mono 12 (EPUB or PDF).
    - Progress: R5Progress sm plus percent in mono 12. Completed books use tone success at 100% with an R5Badge **Complete** (success) in the last column.
    - Saved place: "Saved progress", "Page 190 of 611", "Page 26 of 64", "Not started", or "Progress unavailable" (with info icon) for PDFs where progress is not available.
  - Books in the default frame: Small Things Like These (100%, Complete), The Left Hand of Darkness (100%, Complete), The Overstory (100%, Complete), A Pattern Language (PDF, Progress unavailable), Atomic Habits (7%), Designing Data-Intensive Applications (PDF, 31%, Page 190 of 611), Distributed Systems (PDF, 41%, Page 26 of 64), Everything I Never Told You (0%, Not started), Meditations (0%, Not started), Middlemarch (22%), Piranesi (88%), Thinking in Systems (PDF, 12%, Page 29 of 240), To Kill a Mockingbird (0%, Not started).

### Selected day and missing totals (desktop)
- Same layout. Selected day Dec 17, 2026 (no reading logged): day block shows "Thursday, Dec 17, 2026" and "No reading logged this day." inside hairlines.
- Table shows some rows with **"Progress unavailable"** (for PDFs without saved progress, e.g. A Pattern Language and Everything I Never Told You). Use the info icon and this exact phrase.

### Empty (desktop)
- Totals show zeros: All time 0 min, Today 0 min, This week 0 min, Current streak 0 days, Longest streak 0 days. Books complete **0 books**. Saved PDF progress: "No PDF progress available" (value line).
- Heatmap: empty grid. Date field placeholder "mm/dd/yyyy".
- Day block: "No reading logged this day." under the day heading.
- Book progress: no table. Centred R5EmptyState in the list area, title **"No books in your library yet."** (no body text in the frame), action primary md **Open library**, book-open icon.

### Error (desktop)
- Reading time and Books sections each show a danger R5Banner (no full-page error): **"Couldn't load your reading time."** and **"Couldn't load your book progress."**. Each has an outline sm **Try again** action with the refresh icon.
- Book progress section shows a danger banner **"Couldn't load your book progress."** with **Try again** below the explanation.
- The heatmap and day list are hidden in this state.

### Loading (desktop)
- Header subline is the shorter version: "Reading days follow your account timezone. Completed books and saved book progress are private to you."
- Skeletons (static, R5Skeleton line and block shapes) for each stat value and label, the big figures, and three table rows. `aria-busy="true"` on the content wrapper.

### Mobile
- Frames: 390 x 844 with R5StatusBar and R5Dock (active = analytics). Mobile layout stacks the summary sections (Reading time, then Books), the heatmap (scrolls horizontally, latest week on load), the day detail, then Book progress.
- The desktop table becomes stacked list items: title and author, then format, progress bar with percent, and saved place on one line. "Complete" badge on the right.
- Mobile detail not re-read in this pass. Check the frame before building the list item layout.

---

## Chart and colour rules (Home and Analytics)
- Heatmap uses the accent ramp only (no other hues). Empty cells use the muted fill (desktop) or fg at 7% mixed (Analytics).
- Progress bars: accent for in-progress, success for complete (Analytics table), warning or danger only for storage and errors elsewhere.
- No decorative charts. Numbers use tabular figures (`font-variant-numeric: tabular-nums`).
- Keep the copy plain: no streak or "gamification" language beyond the labels above.

## Open questions (Home and Analytics)
1. Home loading (desktop and mobile) and Analytics mobile detail were summarised from the frame structure and not read in full. Check before building.
2. The "Log reading" action is not on Home or Analytics in the frames. Owner says the live app keeps it: keep the existing Log reading entry (styled to match), placed where it is in the live app.
3. The Home "Jump back in" card is not shown on Home in the frames. Keep it off Home unless the owner says otherwise.
