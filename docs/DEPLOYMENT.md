# Google sign-in and a free public beta

No secret belongs in this document or a PR.

## Do these in this order

1. **Separate databases first.** Make a `dev` branch in Neon for your computer; keep `production` for the live site (see "Keep development separate").
2. **Render region.** `render.yaml` says `singapore`, next to the database. It can never be changed after the service is created.
3. **Secrets.** Make new ones for the live site; don't reuse local ones. `PROXY_SHARED_SECRET` must be the same on Render and Vercel.
4. **Merge to `main`** with all GitHub checks green. Render then builds, updates the database, and starts the new version. If the database update fails, the old version keeps running.
5. **Vercel**, then Google's redirect address, then the bucket's CORS.
6. **Try it on a real iPhone and Android phone** before telling anyone.
7. **Set up backups** (below).

**Changing the database later:** the old version still runs while the database is updated, so a migration must work with both. Add new columns first; remove old ones in a later release. To go back, redeploy the previous commit in Render; don't undo the migration.

## Backups

Neon's free plan can only go back a few hours, and it does not cover the book files.

- **Weekly, and before every release:** with the PostgreSQL tools installed, run `pg_dump --format=custom --file=readshelf-YYYY-MM-DD.dump "<direct connection string>"`. Keep the file somewhere private and encrypted: it contains everyone's notes and emails. Keep the last 4 and delete older ones.
- **Try a restore once before launch:** make a temporary Neon branch and run `pg_restore --clean --if-exists --no-owner --dbname="<that branch's direct string>" <file>`.
- **Book files:** R2 has no undo for deletes. Copy the bucket now and then with `rclone sync` to a private disk or second bucket, or tell readers to keep their own copies.

## Google setup (required before login works)

1. In Google Cloud / Google Auth Platform, create or select the project and configure the app's branding,
   audience, support contact, terms and privacy links. Use only OpenID, email and profile scopes; no Gmail access.
2. Create an OAuth client of type **Web application**. Prefer separate clients for local development and the beta.
3. Local authorized JavaScript origin: `http://localhost:3000`. Authorized redirect URI:
   `http://localhost:3000/api/auth/callback/google`. Use this exact host in your browser, not `127.0.0.1`.
4. For the deployed beta, add `https://YOUR-WEB-HOST` as the origin and
   `https://YOUR-WEB-HOST/api/auth/callback/google` as the redirect URI. The callback is on Next.js,
   which forwards it to Express. Do not register the private Express address as the browser callback.
5. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `apps/api/.env` locally and in the API host's secret
   environment settings for the beta. The owner enters these directly; do not paste secrets into chat or git.
6. Set API `WEB_ORIGIN`, web `NEXT_PUBLIC_APP_URL`, and web build-time `API_URL` to the matching deployment.
   Restart the API after environment changes; rebuild Next.js if `API_URL` changes.
7. Configure the Google audience/publishing state for the intended users. **Audience: External.** Internal only
   permits accounts in the owner's Google Workspace organisation, so ordinary Gmail accounts could not sign in.
   While the app is unpublished, Google limits sign-in to accounts added as test users; that list is a Google
   testing limit, not an application access-control list. Readshelf still permits public registration. A
   server-side tester allowlist needs a separate decision.
8. Test Create account with terms checked, returning sign-in, denied consent, sign-out, reload, uploads,
   and account deletion. A missing configuration produces a readable sign-in error.

**Verified locally 2026-12-08:** with the owner's Web-application client in `apps/api/.env`, `POST
/api/auth/sign-in/social` (direct to Express and through the Next.js `/api` rewrite) returns a real
`accounts.google.com` authorization URL for the `email profile openid` scopes with redirect URI
`http://localhost:3000/api/auth/callback/google`, and Google serves its normal consent page for that URL —
no `redirect_uri_mismatch` or `invalid_client`. Both dev servers start and `/sign-in` renders the Google button
with no password field. The remaining step is a human completing consent with a real Google account, which
cannot be automated here.

Account linking preserves a verified local user's ID when the verified Google email matches. Unverified local
accounts cannot be silently claimed. The owner reports deleting the sole test account; the 2026-12-08 read-only
inspection confirmed zero users/books/pending rows and zero bucket objects. No data migration or wipe was run.
Sign-up and sign-in also work with email and password (D106, D117); a public page needs a connected Google account.

Deletion requires a session younger than five minutes plus the current account email. The UI starts another
Google flow, bound server-side to the original user, and then asks for explicit confirmation. Google may reuse
its own signed-in session: this is fresh OAuth authentication, not a promise that Google will ask for a password.
Account deletion removes files (or records failed deletions for retry) and cascades user data. Redirecting back
from Google never performs deletion automatically.

Set `NEXT_PUBLIC_ABUSE_EMAIL` on the web host to the owner's chosen contact address. It is public.
Replies are manual through the owner's mail app. No SMTP or automated email service is needed for login.

## Chosen free beta stack (2026-12-09): Neon + R2 + Render Free + Vercel

The owner chose to start on free tiers and watch where limits bite. "Cloudflare" here means **R2 object
storage only** - it is Cloudflare's S3-compatible bucket product, and the API talks to it with the ordinary
S3 API (`S3_*` env vars). Cloudflare does not offer a Postgres database; Postgres stays on Neon.

| Piece | Service | Free allowance that matters first |
|---|---|---|
| Postgres | Neon (one project) | 100 CU-hours, 5 GB egress, 1 GB storage per project |
| Book files | Cloudflare R2 (Standard) | 10 GB-month, 1M Class A / 10M Class B ops, free egress |
| API | Render Free web service (`render.yaml`) | 750 instance hours per workspace per month, shared; sleeps after 15 min idle (~1 min wake) |
| Web | Vercel Hobby | bandwidth/function limits; no sleep concept |

### Cloudflare R2 setup

1. Dashboard → R2 → **Create bucket** (private), e.g. `readshelf-beta`. One bucket per environment.
2. R2 → **Manage API tokens** → create a token with Object Read & Write limited to that bucket.
   Copy the Access Key ID and Secret Access Key.
3. API environment: `S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, `S3_REGION=auto`,
   `S3_BUCKET=readshelf-beta`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE=true`.
4. Allow the web origin to upload/download directly: with `WEB_ORIGIN` set,
   `npm run storage:cors -w api` (safe to re-run).

### Render setup

1. Render → New → **Blueprint** → pick this repo. It reads `render.yaml` (free plan, `readshelf-api`).
2. In the service's Environment tab, fill every `sync: false` variable. Generate fresh secrets for
   `BETTER_AUTH_SECRET` and `WEBHOOK_ENCRYPTION_KEY` - do not reuse local ones.
3. Migrations run during each build (`npm run db:deploy`), after the code compiles and before the new version starts.
   Deploys wait for GitHub's checks (`autoDeployTrigger: checksPass`).
4. `WEB_ORIGIN` must be the final Vercel URL (and `TRUST_PROXY=1` behind Render's edge).

### Vercel setup

1. Import the repo, **Root Directory** `apps/web`.
2. Environment variables: `API_URL` = the Render API URL (build-time - the rewrite target),
   `PROXY_SHARED_SECRET` = the same value as on Render, `STORAGE_ORIGINS` = the same address as
   `S3_ENDPOINT` (needed at build time: browsers may only load files from there), `NEXT_PUBLIC_APP_URL` = the Vercel URL, `NEXT_PUBLIC_ABUSE_EMAIL` = owner's contact address.
3. Google console: add `https://<vercel-host>` as an authorized origin and
   `https://<vercel-host>/api/auth/callback/google` as a redirect URI (the callback reaches Next.js,
   which forwards it to Express).

## What Cloudflare can and cannot do here

| Service | Role | Fit |
|---|---|---|
| Cloudflare R2 Standard | Private PDFs/EPUBs | Good candidate: S3-compatible, no internet egress fee, monthly free allowance |
| Cloudflare Workers + Cron Triggers | Periodically run a small job or invoke a protected job endpoint | Candidate for a later scheduling change; does not run the current Express process unchanged |
| Cloudflare Workers + Next adapter | Host the web app | Requires testing our Next.js 16 feature support; Vercel is the simpler first deployment |
| Render Free | Run the existing Express app | Simple beta option; sleeps after 15 minutes without inbound traffic, delays jobs |
| Neon Free | PostgreSQL | Keep it; avoid unnecessary queries that prevent scale-to-zero |

Proposed beta combination: Vercel + Render Free + Neon + R2. This is a recommendation, not a locked vendor
decision. R2 currently includes 10 GB-month Standard storage and operation allowances; excess usage is billable.
Keep the bucket private and use existing presigned URLs. Configure CORS for the exact web origin, GET/PUT/HEAD
and required headers. Verify 50 MB uploads, range reads, deletion and quota enforcement on the selected vendor.
Do not route book bytes through a Worker or public bucket just to use Cloudflare.

## Background jobs: why free hosting needs care

Current code: `src/jobs/webhook-worker.ts` queries every 15 seconds, and cleanup queries every five minutes.
Both run inside Express when `JOBS_ENABLED=true`. The outbox saves pending webhook work in PostgreSQL.

- On Render Free, jobs stop when the API sleeps and resume when it wakes. This delay is accepted by D089.
  Low activity can fit free limits, but a busy beta can keep the API and database awake.
- On an always-running host, empty polling can keep Neon active all month. At an illustrative 0.25 CU,
  30 continuously active days use 180 CU-hours, above the current 100 CU-hour Free allowance.
- A ping every few minutes is not a free fix: it can defeat sleeping and consume both hosts' allowances.
- Turning `JOBS_ENABLED=false` without a replacement stops webhook deliveries, abandoned-upload cleanup,
  and failed-delete retries. Do not use that as a production cost shortcut.

Two reasonable choices to discuss before implementation:

1. **Small beta, simplest:** keep the in-process worker and accept sleeping/delays. Monitor Neon compute and
   API usage. No always-on pinger. This does not guarantee $0 under arbitrary traffic.
2. **Scheduled work:** turn off the loops only after a scheduled replacement is deployed. A Cloudflare cron
   Worker could invoke a dedicated authenticated API endpoint every 15–30 minutes. The API processes a bounded
   batch; secrets stay server-side; overlapping runs need an atomic lease; queued retries survive failures.
   Test Render cold starts against Worker/request time limits—one failed wake-up must not lose work. Reuse the
   existing `runWebhookWorkerOnce` / `runCleanupOnce` functions. Do not expose an unauthenticated cleanup URL.

A cron request still wakes Neon, which stays awake for about five idle minutes afterward. A fifteen-minute
schedule can consume roughly 60 CU-hours/month at 0.25 CU even before reader traffic and longer jobs. Thirty
minutes reduces baseline wake-ups but increases webhook/cleanup delays. Scheduling needs measurement, not a
promise of unlimited free compute. Moving jobs fully into Workers/Queues is another option, but requires an
adaptation of database access, delivery code and retry ownership; it is not part of Google auth.

## Keep development separate from real readers

The current linked default branch named `production` has been used for development and is now empty. Keep
production credentials only in the deployment; point local work at a separate `dev` branch before accepting users.

1. Inspect the project's branch settings in Neon. Use an empty/schema-only development branch once production
   has real users, unless copying personal data is explicitly needed and approved.
2. `neon.ts` never expires the branch named `dev`; other new branches still expire after 7 days.
3. Create/select `dev` with Neon CLI/Console, then pull its environment into the local
   gitignored environment file. Check for older `DATABASE_URL`/`S3_*` entries in `apps/api/.env`: those take
   precedence over the root `.env.local` and can accidentally keep local code pointed at production.
4. Neon Object Storage branches with the database. **External R2 does not:** create private `readshelf-dev`
   and `readshelf-beta` buckets, with credentials restricted to the correct bucket. Never give previews beta keys.
5. Apply committed migrations with `prisma migrate deploy` to the intended deployment only after checking its
   target. Keep development migrations/tests on dev or a disposable branch. Do not run reset commands on beta.
6. Check both database and bucket targets before trying uploads or deletion. Rotate accidentally shared keys;
   changing a Git branch alone does not change cloud resources.

No live branches, buckets, CORS rules or credentials are changed by this PR.

## Other launch checks

- On GitHub: Settings → Branches → protect `main`: require a pull request and the four CI checks.
- Test Google sign-in through the deployed web origin, then upload → read → save → reopen; test two-device
  progress, private-data isolation, deletion retries and webhook wake-up behavior.
- Start small, watch compute/storage/egress, and decide whether an application tester allowlist is desired.

Provider references checked 2026-12-08: [Render Free](https://render.com/docs/free),
[Neon pricing](https://neon.com/pricing), [Neon scale-to-zero](https://neon.com/docs/introduction/scale-to-zero),
[R2 pricing](https://developers.cloudflare.com/r2/pricing/),
[Worker Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/).
