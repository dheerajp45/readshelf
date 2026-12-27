# Flows

Architecture flows in plain steps. Learn these; agents must not invent conflicting flows.

Add new flows when a phase designs them. Keep steps short.

---

## Flow: Progress auto-save (+ Save button)

**Phase:** 2 · **Decision:** D022

1. Reader engine reports a new position (page / spine+%).
2. App updates **in-memory** current progress; sets **dirty = true**.
3. Status UI → **Pending** (“Saving soon…”); debounce timer restarts (~2–5s).
4. When timer fires (or user clicks **Save progress**, or tab hide/leave): call `saveIfDirty()`.
5. Status → **Saving…**; API **upserts** one progress row for `(userId, bookId)`.
6. On success: dirty = false; status → **Saved**.
7. On failure: keep memory position; status → **Error** + Retry.

```
move → memory + dirty → debounce → API upsert → Saved/Error
                ↘ Save button / tab hide ↗
```

**Looking around after a big jump (D126).** Rules: `reader-return-point.ts`. The pause itself is in `reader-save-queue.ts`, so closing or hiding the tab can't save a peek.

1. A big jump by Contents, search, bookmark, annotation, link or the page box: more than 2 pages (or spreads), or another chapter. EPUB counts 1,500 characters as a page; PDF chapters are the top level of its outline.
2. The place read just before is saved, then auto-save pauses and **"Back to page N"** shows. More jumps keep the first place.
3. Auto-save resumes when the reader goes back, reads 3 pages past the landing (flipping back and forth doesn't count), closes the button, presses **Save progress**, or moves on purpose (another device's place, a paper log).
4. **Skim** never shows the button. Turning Skim on while it shows removes it, and leaving Skim returns to that old place.

---

## Flow: Book upload (presigned / direct-to-storage)

**Phase:** 3 · **Decision:** D029–D034

1. User picks a PDF or EPUB in the browser.
2. Client → API: “request upload” with filename, declared type, byte size.
3. Server checks: logged-in user, type allowed, size ≤ max, user quota remaining (finalized books **plus** unexpired pending uploads — D088), ToS acknowledgement rules.
4. Server creates a planned **object key** (e.g. `users/{userId}/books/{uuid}.pdf`), saves a **PendingUpload** row (expires in ≈ 15 min), and returns a short-lived **presigned PUT URL** (+ any required headers; exact size signed where storage supports it).
5. Browser **PUTs file bytes straight to object storage** (not through our Node server body).
6. Client → API: “finalize upload” with object key.
7. Server verifies the PendingUpload is unexpired, the object exists, and its size is ≤ declared and ≤ 50 MB (otherwise deletes the object + clear error); checks **magic bytes** / EPUB zip structure.
8. Server rejects **password-protected / DRM-locked** files with a clear error (D035).
9. Server **extracts** totals/metadata from the file (page count for PDF; OPF fields + per-chapter character counts for EPUB — D084). User cannot invent `totalPages`.
10. If required extraction fails (e.g. cannot read PDF page count) → clear error; do not create a completable book row (see D034).
11. In one transaction: write **Book** row (owner, key, size, format, extracted + editable title/author, totals) and remove the PendingUpload.
12. Library UI refreshes; user can open the book.

**Abandoned uploads (D088):** a background cleanup job deletes expired PendingUploads and their storage objects.

```
request → authorize + PendingUpload + presign → browser PUT to storage → finalize
    → verify + extract → DB book row (pending removed) → library
```

---

## Flow: Open book for reading (private file)

**Phase:** 3 (download) · uses Phase 2 reader

1. User opens `/read/[bookId]`.
2. Server checks ownership (or catalog permission).
3. Server returns book metadata + **short-lived presigned GET URL** (or streams via authorized proxy only if we later decide — default presigned GET).
4. Client downloads the **whole file** from that URL with a progress bar (D085); PDF.js opens it from memory, epub.js loads the whole EPUB.
5. App restores **last progress** (D025).

---

## Flow: Delete book

**Phase:** 3 · **Decision:** D032

1. User confirms delete on a library item.
2. Server checks ownership.
3. Server deletes related progress/annotations/notes/bookmarks (**cascade**).
4. Server deletes DB book row.
5. Server deletes storage **object** (if delete object fails, log + retry/orphan cleanup job later — must not leave silent orphans forever).
6. Library refreshes.

---

## Flow: Manual offline reading log (paper / real-life)

**Phase:** 2 · **Decision:** D007, D021, D056, D091

1. User read a **paper copy** (or outside our reader) for a library book.
2. Opens **Log reading** (library or reader) — UI copy must say this is for real-life/paper, not “you’re offline in the app.”
3. Enters required position (PDF page / EPUB %) + optional minutes, date, note.
4. If the entered position is **behind** the current position, the form shows an unticked checkbox: "Also move my reading position back to page N" (D091).
5. API stores `offline_log.created` and updates progress:
   - ahead of current → current moves forward
   - behind current → current moves back **only if** the box was ticked
   - furthest is always max-only (D050)
6. **Not** used as the recovery path when the web app loses network (see below).

---

## Flow: Webhook delivery (outbox)

**Phase:** 8 · **Decision:** D057–D062

1. Activity saved (highlight, progress, log reading, …) in a DB transaction.
2. Same transaction inserts an **outbox** row (event id, endpoint targets or “fan out later”).
3. API returns success to the user (does not wait on their URL).
4. Worker (inside Express, D089) picks outbox → checks the endpoint's resolved IP is public (SSRF, at send time — D090) → HTTPS POST with Bearer + HMAC + timestamp; redirects not followed.
5. Log delivery attempt; retry with exponential backoff on failure. If the server was asleep, the worker drains the outbox when it wakes.
6. User can view delivery history; rotate secrets with dual-secret window.

---

## Flow: Network down in V1 (app offline message)

**Phase:** 7 · **Decision:** D056

1. Browser detects offline / API unreachable.
2. Show clear banner: library sync/reader/upload need network; try again when online.
3. Do **not** suggest Log reading as the fix for lost Wi‑Fi.

---

## Flow: Frontend ↔ Express API (shape)

**Phase:** 4 · **Decision:** D036

1. User uses **Next.js** UI (may be SSR’d on the Next server).
2. Browser calls **`/api/…` on the web app's own origin**; Next.js rewrites forward it to **Express** (D080). Next.js server code (SSR) calls Express directly, forwarding the user's cookie.
3. Express authenticates the request — Better Auth HTTP-only session cookie for the web app (D039, D042), or a personal API key in `Authorization: Bearer` for scripts (D098).
4. Express authorizes (e.g. book.userId === currentUser).
5. Express uses **Prisma** → **PostgreSQL**; file ops use object storage.
6. Express returns JSON + standard error shape (D037).

```
Browser → Next.js (/api rewrite) → Express REST → Prisma/Postgres
                                              ↘  S3-compatible storage
```

---

## Flow: Cross-device sync (poll)

**Phase:** 6 · **Decision:** D048–D052, D082, D092

1. Device registers (or reuses) a **device** row after login.
2. Device **pushes** local changes via normal REST + idempotency keys.
3. Progress writes: auto-save updates `currentPosition` **forward-only**; Save/TOC may set exact current (including back); explicit Save also sets `furthestPosition` to the saved place (D108), while auto-save only raises it (max). Cross-device merge is LWW on accepted current writes.
4. While app is open, device **polls** `GET /sync?since=N` on an interval (`N` = last change-counter number seen — D082).
5. Server returns synced rows with `syncVersion > N` (including tombstones); client applies them; stores the new cursor.
6. **If a book is open (D092):**
   - another device's `currentPosition` that differs from the open page → small banner "You reached page 90 on Phone · Jump there"; nothing moves unless tapped
   - new/changed highlights, bookmarks, notes → appear in place
   - reading-settings changes → applied next time the book opens
7. (Later) SSE may push “something changed” so poll happens immediately — optional.

**Not the same as:** progress save status countdown (Pending → Saved). That only means *your* write finished.

---

## Flow: Mutating activity (state + event + idempotency)

**Phase:** 5 · **Decision:** D043–D046

1. Client sends mutate request with **Idempotency-Key**.
2. If the key is already in **IdempotencyRecord** with the same request → return the stored response (no duplicate). Same key with a different request → error (D087).
3. Else in one **transaction**: update **current state** row(s) (+ bump `syncVersion`, D082) + insert **activity event** when the action emits one (UUID, server `createdAt`, type, payload) + save the IdempotencyRecord.
4. Return result; later Phase 8 may outbox the event for webhooks.

---

## Flow: Reading session (simple)

**Phase:** 5 · **Decision:** D047

1. Open reader → `session.started` (+ session state row).
2. Read as usual (progress state updates per D022).
3. Leave reader or idle timeout → `session.ended` with duration.
4. No WPM/heatmap/leaderboard in V1.

---

## Flow: Sign up / login / session (Better Auth)

**Phase:** 4 · **Decision:** D039 → D103

1. User chooses Google on Sign in, or accepts the terms on Create account.
2. Browser calls Better Auth on Express through the Next.js `/api` proxy (D080).
3. Better Auth generates state/PKCE and redirects to Google with basic identity scopes.
4. Google returns to the web origin's `/api/auth/callback/google`. Better Auth checks state and exchanges the code.
5. The server requires Google's verified-email claim. New users require terms acceptance recorded in server-controlled OAuth state. Verified existing emails may link without changing the user ID.
6. User/account/session rows live in Postgres; the browser receives an HTTP-only first-party session cookie.
7. Logout clears the session. Password, reset and verification-email endpoints are disabled; no SMTP is used.

**Email gate (D117):** uploads need only a signed-in account. A public page and webhooks need `emailVerified`.

**Disabled accounts (D097):** sign in is refused with `ACCOUNT_DISABLED`.

---

## Flow: Delete account (self-serve)

**Phase:** 12 · **Decision:** D094 · **Step:** 1b

1. User opens Settings → **Delete account**; the dialog explains that all books, annotations, and history are removed and cannot be recovered.
2. User signs in again with the same Google account, returns to Settings, and explicitly types the account email to confirm. The server requires a session younger than five minutes and the correct Origin (D103). A Google redirect alone never deletes the account.
3. Server deletes every storage object the user owns (books, covers, pending uploads). A failed object delete goes to the cleanup retry path (D088).
4. Server deletes the User row; all user-owned rows go with it (cascade).
5. All sessions are deleted → every device is signed out.
6. Browser lands on a signed-out page confirming the deletion.

---

## Flow: Personal API key (create → use → revoke)

**Phase:** 12 · **Decision:** D098 · **Step:** 5b

1. Signed-in user (verified email) opens Settings → Integrations → **API keys** → Create: name, level (Read-only / Read & write), expiry (30/90/365 days/never; default 90).
2. Server generates prefix + 32 random bytes, stores only the SHA-256 hash + last 4, and returns the full key **once**. UI says "copy it now — you won't see it again".
3. Script calls `<web origin>/api/v1/…` with `Authorization: Bearer <key>` (+ `Idempotency-Key` on writes).
4. Express hashes the key → looks it up → refuses if unknown, revoked, expired, or the account is disabled → checks the level and session-only routes → runs the same route logic as the web app (same events, webhooks, sync). Records the key as the source; updates "last used" at most ~hourly.
5. **Rotate:** create a new key → swap it into the script → revoke the old one.
6. **Revoke:** takes effect on the next request.

---

## Flow: Takedown / disable (owner script)

**Phase:** 12 · **Decision:** D068, D097 · **Step:** 1b

1. Complaint arrives at the report contact; the owner checks it is valid (D068).
2. **Remove book:** owner runs `npm run admin:remove-book` with the book id + reason → normal delete-book flow (cascade + storage object) + a `ModerationAction` record. User notified when appropriate (D068).
3. **Disable account** (repeat valid complaints, counted from `ModerationAction` rows; threshold with P007): owner runs `npm run admin:disable-user` → `disabledAt` + reason set, all sessions deleted, `ModerationAction` record written. Data is kept.
4. Agents never run these scripts against production.

---

## Flows to add later

| Flow | Phase |
|---|---|
| Catalog import of public-domain book | 3/6 boundary |
| Showcase: turn profile on, claim username, pick books (D095; highlights stay private — D006) | after showcase build |
