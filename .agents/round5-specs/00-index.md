# Round 5 UI specs: index

Source: Doop canvas `-HkEGUxP55`, page `AbMHxP1TKE` ("Round 4 — Fresh direction (my own)", which holds the Round 5 frames), overview frame `GaAecjvfEp` ("R5 · Overview — start here"), style guide `r5-design-system`, tokens `--*-r5-*`, components `R5*`. Read-only extraction on 2026-12-24. No frames, statuses, tokens, components or pages were changed. All R5 frames are status Draft (none approved).

Build order: read tokens.md, then design-system.md, then shell.md, then the screen file for the slice you build. Dark values and mobile twins are in the same files.

## Files

| File | Covers |
|---|---|
| tokens.md | Every `r5-*` colour, radius, spacing, font, size token; font loading; shadows, motion, breakpoints (none tokenised) |
| design-system.md | Rules and component anatomy: Button, IconButton, Field, Checkbox, Switch, Tabs, Chip, Badge, Progress, Avatar, Book, CoverTile, Cover, Resume, Banner, Toast, Menu, Dialog, Sheet, SettingsRow, EmptyState, Skeleton, Dock, TopBar, MobileBar, AuthBook |
| shell.md | Signed-in shell: top bar, pill nav order, search, theme toggle, account avatar, page header, mobile dock and bars |
| landing-auth.md | Landing sections and copy; sign in, sign up, Google consent, error and disabled states |
| library.md | Library grid, list, filters, sort, search, empty, loading, unverified email; Upload, Edit details, Delete, toast, upload errors |
| home-analytics.md | Home (default, selected day, new account, loading, error); Analytics (default, selected + missing totals, empty, error, loading) |
| settings-public-legal.md | Settings sections, inline webhook form, dialogs, device sign-out, public shelf, legal pages |
| reader.md | PDF and EPUB reader: top and bottom bars, panels, themes, mobile footer, loading, error, sync notice |
| states.md | 404, server error, offline, session expired, rate limited, error patterns, loading patterns |

## Frame inventory by screen

Desktop Light id first. Dark and Mobile twins share the same name pattern (`… — Desktop · Dark`, `… — Mobile · Light`, `… — Mobile · Dark`) and are listed in the overview column. Only the Light id is given here to keep the list short; find twins with get_canvas `query`.

Reference frames: HcyzfuT9mA (design system light sheet), -AT6UmATNC (dark and mobile shell sheet).

| Screen | Frames (Desktop Light ids) |
|---|---|
| Library | Grid 53QEKdPMQq · List S0CKljw1Vq · Book actions _CNdxDRHZz · Search results oFVG-1_LT2 · No results jUpdKbfDpL · Empty WQ289a2ppk · Loading Fc077tteeI · Unverified email y6rWzPcIdP |
| Mobile library | Grid Rmd8LQuy7y · List ZSUqv3Wl3k · Book actions ER_ff4LTha · Search piuCgCRAWM · No results CTKEfF4Fzm · Empty irnp0kzLrm · Loading wxPR8rbngI · Unverified uiPWGTn3Vj |
| Upload | Choose files PmKXNmuKKK · In progress _8xk1k1Hhz · Errors laJjMzVckZ · Storage full 1L2EQIplG- · Paused (mobile) -AwyJFON-x · Choose (mobile) StStsZB0wT |
| Book | Edit details PEVBGT2DK4 · Delete confirm woynOY7Jpu · Deleted toast hQhNI-EE8c |
| Landing | Full page NrOKQDrSdg (1280 x 5325) · Menu open (mobile) I6dsQQhncJ · Full page mobile rqLzI6w-lG |
| Sign in | tebYhe7qqs · wrong password c6q9hpViev · opening Google v4ufaQoOtE · Google cancelled xCGOpz47QW · account disabled ezcUU1JPcE · mobile nYm35m7k4y |
| Sign up | DXRP1hCrCC · Google consent 1O2FdvI6HG · mobile kAvDma8dLt / iUlUGiQQTY |
| Home | Default 23VhVUYiL3 · Day selected kM5v_FKlc1 · New account epoZOyMG8p · Loading coWdt1KMKC · Error ifj9IMpHFB |
| Home mobile | Default v1eYvby9Xq · Day selected a77Cs8qRKI · New account CnWvaGtM6M · Loading 03kpU7ALnk · Error gicmcrxHDE |
| Analytics | Default woHH_3j3DP · Selected + missing ZujnG3KA2q · Empty PTozFtBfEK · Error -b3wgGJhjl · Loading bA3g-q9kr0 |
| Analytics mobile | Default 8ajSWY-fWU · Selected ngQJk8od9z · Empty mOs39qlmNP · Error PcNECrqNMl · Loading 27-XFfmPrD |
| Settings | All sections 3At5vomUwX (1280 x 3650) · Change password Sn5BH5zHwA · Add webhook TA2GgKaKpj · Delete account 7BhLXfniUH · Device sign-out CuQalmSxCq · Webhook secret xcSZKEJyky |
| Settings mobile | Index jGoYezNOkI · Account 1rC1tNJQHR · Reading I7BkNd86oD · Analytics O6FQ14K8iN · Appearance 8zQ_7D-GlQ · Devices NYoe6Qgspd · Integrations dsbbsou4fV · Danger zone clq0ardFnO · Public shelf KgxpQObGAx · Change password vPqjaHlLeG · Add webhook cJn3ie7aiy · Delete SMT7Dl1tXr · Sign-out ByScwJgo7b |
| Public shelf | Showcase H2nNEVGK6p · Not found cA4GspdImW · Loading QD9XH0kOVP · mobile oqtqagr9r7 |
| Legal | Terms LgkD1bFblp · Privacy VrII9fyV7C · Report content GRG2DUmnqH (mobile: d7v8qa4xkc / QoByRHgJ4_ / gvGkUZdK7p) |
| PDF reader | Reading J7BNmAKsEK · Contents Xt32sHowMG · Display 5FHtljPhO- · Search CEDACZgR_o · Scanned search 6MwdjlfmNq · Sync notice IyrNOZUGHi · Loading 2V_kKo7DgI · Error GUX5lT0VC8 |
| PDF reader mobile | Reading h8qORBNr4E · Contents IrLSp1B59g · Display 0RfD528Oex · Search syRnmFrrO8 · Scanned kkQeIF3bT- · Sync HApj19kItA · Loading c504j3quVV · Error NkoErX0vr1 |
| EPUB reader | Reading dPEgjlZrKL · Sepia DvKBHt9yBe · Night _igG1RSe6_ · Display LEwJJFhJkr · Contents UfIUhWlget · Search -P5FW6MNa- · Loading 988JBegpZe · Error 4kAODezDzw |
| EPUB reader mobile | Reading kOCTStJBiP · Sepia pqrVJIXuHY · Night IPMUf6-aM- · Display 0qYUwmh7yw · Contents tc1VMnd_fv · Search 1ia-8rJ02v · Loading PNj9AiMohj · Error WHLO1T0OP4 |
| States | 404 EHQYrFoPUG · Server error f6dbAaY_Tc · Offline CxrMU4zQUt · Session expired 2R3CTlcpWP · Rate limited E9MImLX6CU |

## Owner decisions (Dec 24) and where they are applied

| Decision | Applied in |
|---|---|
| Library filter tabs (All, Reading, Not started, Finished): KEEP | library.md, design-system.md |
| Library sort control ("Last read"): KEEP | library.md |
| Library "Jump back in" cards: REMOVE | library.md (not on Library); see open question 1 below for landing |
| Server error page: KEEP | states.md |
| Offline notice (D056): KEEP | states.md, library.md |
| Log reading: omitted from mockups; live app keeps it, styled to match | shell.md, home-analytics.md, reader.md, 00-index (here) |
| Night reader theme: top and bottom bars go dark too | reader.md |
| Account-disabled screen: NO "Contact support" | landing-auth.md |
| Keep R5AuthBook | design-system.md, landing-auth.md |
| Typographic covers (title and author on a tinted block) | design-system.md (R5Book, Cover), library.md |
| Inline webhook form | settings-public-legal.md |
| Error buttons say "Try again" | states.md, library.md, home-analytics.md, reader.md |

Also kept from the overview: tall mobile frames are scroll documentation; status bars are one style everywhere (R5StatusBar is mockup chrome, not built in the app).

## Discrepancies found in the canvas (for the owner)

1. **Overview says "Log reading — removed for now"**, but the owner decision says keep the existing Log reading entry. Specs follow the owner decision.
2. **Covers**: R5Book and Cover components are typographic only. Frames still pass `image` and `kind` props (legacy, unused). Specs follow the owner decision (typographic default, user upload replaces).
3. **Landing** still shows an illustrative "Jump back in" card (R5Resume and four R5Books). The owner removed these from the Library page only. Confirm the landing keeps them.
4. **Token coverage**: no shadow, motion, breakpoint, line-height or letter-spacing tokens exist. Specs quote values from the guideline and frames; implementers should add those as app tokens.
5. **Dark twins** were assumed to switch tokens only. The Dark frames use `data-doop-theme="dark"`; the Night reader sets this on `<html>`. Spot-checked on Library and Auth, not every pair.
6. **Account menu**: avatar in the top bar has no menu frame.
7. **Sort options** (labels beyond the button "Last read"): not drawn anywhere.
8. **Selection toolbar** and the **annotations panel** have no dedicated frame.

## Open questions (collected)

1. Landing "Jump back in" card: keep or remove? (see discrepancy 3)
2. Sort options and labels for the Library "Last read" control.
3. Account menu items (avatar click).
4. Selection toolbar actions and the annotations panel layout (no frame).
5. Read vs Skim behaviour in the PDF Display panel (copy only in the frame).
6. Scanned-PDF search notice wording (frame 6MwdjlfmNq not re-read).
7. Which pages show the offline banner beyond Library.
8. Mobile frames not re-read in detail: Settings sub-sections, Public shelf mobile, Analytics mobile detail, Upload in progress/paused mobile, Landing mobile menu, EPUB Contents and Search, PDF Search and Sync mobile, Legal Terms and Report full copy. Check each frame before building that slice.
9. Home loading frame and reader loading frame were described from structure, not read in full.

## Blockers

None. All requested Doop reads succeeded (auth worked, canvas readable). One lookup failed only because of a typo in a frame id (corrected on retry).
