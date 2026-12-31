# Architecture

```
visitor ── badrylabs.com ─────── apps/web  (Worker, TanStack Start)  ── service binding ─┐
owner ──── hq.badrylabs.com ──── apps/hq   (Worker, TanStack Start + Hono at /api) ◄─────┘
phone ──── hq.badrylabs.com/api ─┘   │  D1 apac · KV snapshot · R2 backup · Queue · Cron
                                     ├── service binding + secret ── CatatKerja /api/ops/v1
                                     ├── service binding + secret ── CatatSaldo /api/ops/v1
                                     └── GitHub · Play · Cloudflare analytics · Telegram · FCM
```

## Two Workers, not one
The public site must stay tiny and hold no secret. It reads the published snapshot (KV key `site:snapshot`) and hands a
story, a visit or an error report to hq through a service binding to `SiteEntrypoint`, which hq's public address does not
serve. Everything with accounts, data and jobs is in hq. See `adr/0001`.

Both are configured in `apps/*/cloudflare.config.ts` and driven by the `cf` command, not by wrangler.

## Stack
| Part | Choice |
|---|---|
| Web framework | TanStack Start and Router on Cloudflare Workers (`@cloudflare/vite-plugin`), React 19. The site renders with it on the server only: visitors get finished documents and no React (an empty hydrated page weighs 110 KB) |
| Data in the browser | hq: TanStack Query |
| API | Hono with `@hono/zod-openapi`, mounted in hq as a Start server route `/api/$`; typed client for web, OpenAPI for Android |
| Validation | Zod 4 in `packages/contract`, one source for web, API and Android models |
| Data | D1 (`--location apac`, read replication through the Sessions API), Drizzle |
| Sign-in | Better Auth: password, TOTP, recovery codes; cookie on the web, bearer token in the Android app |
| Style | Tailwind CSS v4 with tokens from `packages/ui`; icons in hq from `lucide-react` |
| Motion on the site | GSAP (ScrollTrigger, MotionPath, SplitText, DrawSVG, CustomBounce, Observer, Inertia), Planck for the jar, both loaded late; see `motion.md` |
| Android | Kotlin, Compose, Navigation 3, Ktor client, Room, WorkManager, Glance, FCM |
| Checks | Biome, TypeScript, Vitest (Workers pool), Playwright with axe, Gradle lint and unit tests |

Versions are in `package.json`, `apps/*/package.json` and `apps/android/gradle/libs.versions.toml`. Take the newest stable
release when a package is added, and read its docs first (`bunx @tanstack/intent@latest list`).

## How the site stays fast
1. HTML comes from the edge: rendered from the KV snapshot and kept in the Workers cache. The key holds the snapshot
   version, a hash of its content and the commit, so publishing and deploying both change the next answer.
2. The first paint needs no JavaScript. The B, the ball and the headline are HTML and inline SVG; the heading is the LCP.
3. Motion code loads after the first paint. The jar physics loads when CatatSaldo is one screen away.
4. Animations change only `transform`, `opacity` and `clip-path`. No layout reads while scrolling: stations are measured
   once and again on resize.
5. Pictures are AVIF with WebP behind it, with fixed sizes. Product screens are real screens, not redrawn ones.
6. Budgets (gzip): first load JS 90 KB, motion 75 KB, physics 60 KB, CSS 20 KB, fonts 60 KB. CI fails above them.

Measured on 2026-12-30 with a local build, 390 px, 4x slower CPU, 150 ms and 1.6 Mbit/s: LCP of `/` 1.93 to 1.96 s, CLS 0,
slowest reaction 72 ms, no dropped frame over the whole page.

Live on the same day, from Indonesia with the same slow phone: LCP of `/` 2.24 to 2.44 s, `/ngobrol` 0.84 to 0.90 s, sign-in of
hq 0.83 to 0.95 s, CLS 0, a tap 32 ms at most. Answers after the TLS handshake, twelve each: `/` median 83 ms and at most
266 ms, `/health` 77 and 123 ms, an hq API call without a session 133 and 188 ms.

On the owner's POCO F6 (Brave 159, empty cache, its own connection), one run on 2026-12-30: LCP of `/` 1.98 s, of the product
pages 0.47 to 0.57 s, `/ngobrol` 0.72 s; CLS 0; a tap 72 ms at most. While flicking through a page the median frame took
16.6 ms and the 95th percentile 25 ms (16.7 on two pages), so the frame budget is not met everywhere; one frame in all was
above 50 ms. Safari and Firefox are not measured.

## The site's code
- `src/scenes/` draws the scenes as HTML and SVG, measured in `--u`, one unit of the drawings; `scenes/home.tsx` joins them
  for `/` and `/en`. `src/styles/` has one file per scene. `src/shell/before-paint.ts` runs before the first paint.
- `src/client/main.ts` is the only entry. `client/bola/` is the engine of the ball, `client/adegan/<scene>.ts` what the ball
  does in one scene (hooks in `bola/scene.ts`), `client/tenang.ts` the same results without motion. Planck is only in
  `adegan/toples.ts`.
- Sound: scenes call `bunyi()`, which does nothing until the switch in the footer loads `suara.ts` and its six samples. The
  samples are drawn by `scripts/suara.ts`.
- `src/entry/` holds the form, the sent page, 404 and the privacy page. What is stored changes: `privasi-words.ts` and its
  date change with it.
- `vite build --mode sample` builds the site with the sample snapshot of the contract instead of KV; the browser tests use it.
- A story needs JavaScript, because the bot check does. Without it the form says so and offers WhatsApp.

Kept in the browser: cookie `kontak` (10 minutes, only for the sent page), in the tab the draft of the form and whether the
opening has played, and `suara` in `localStorage` while the sound is on.

### Product pages
Each page has its own files and its own route.

| What | Where |
|---|---|
| Markup and words | `src/pages/<slug>/index.tsx`; shared parts in `pages/kerangka.tsx`, data in `pages/data.ts` |
| Style, only loaded there | `src/styles/pages/<slug>.css`, after `bersama.css` |
| The ball | `src/client/pages/<slug>/gerak.ts`, one entry per `data-adegan`; the same engine as at home |
| Controls without motion | `src/client/pages/<slug>/tenang.ts` |
| What grows into what | `src/styles/jembatan/<slug>.css`, and `data-jembatan` on the element it grows into |
| Tests | `e2e/<slug>.spec.ts`; `e2e/pages.spec.ts` runs head, widths, axe, no script, reduced motion and Back for all |

`/unduh/pairdraw/{mac,mac-intel,windows,linux}` leads straight to the installer of the newest release
(`src/server/download.ts`); when GitHub gives no answer, to its list of files. Pages are cached for everybody, so they hold a
button per system and `before-paint.ts` names the visitor's one on `<html>`. This happens only while the link of Pairdraw in hq
is its releases page. A renamed installer in a release of Pairdraw has to be changed there too.

Names of `data-adegan` are unique on the whole site. A product that is hidden in hq has no page and no link. The size budgets
hold for every page alone. Measured on 2026-12-30 on a local build, headless Chromium at 390 with 4x CPU, 150 ms and
1.6 Mbit/s: LCP 1.16 to 1.58 s, CLS 0.

## Data (D1)
| Table | Holds |
|---|---|
| `apps`, `site_versions` | order, visibility, texts and links; every published snapshot |
| `stories` | text, name, contact, state, idempotency key |
| `site_visits_daily`, `visit_seen` | visitors and clicks per WIB day; salted hashes, emptied every night |
| `health_checks` | one row per app and check, kept 90 days |
| `daily_metrics` | app, WIB day, metric, value: totals of the apps, GitHub (`repo_views` and `repo_clones` in UTC days), Play |
| `events` | what is pinned to the line: releases, outages, builds, reviews |
| `alerts` | opened, closed, and when each channel was told; this row is the outbox |
| `app_errors` | errors of site and hq, cleaned of personal data, kept 30 days |
| `play_reviews` | stars, text and version without the writer's name, kept 12 months |
| `devices` | push address per phone |
| `audit_log` | who did what; for an action also the claim on its idempotency key |
| `settings` | last good answer of Cloudflare, GitHub and Play, state of the watched jobs, switches, heartbeat |
| `rate_limits` | counters |
| Better Auth tables | the owner, sessions, second step |

Names and emails of people in CatatKerja and CatatSaldo are never in this list. Every table that is filtered or sorted by time
has an index on it.

## API
The full contract is `packages/contract/openapi.json`, written from the Zod schemas (`bun run openapi:write`).

| Path | Who | Notes |
|---|---|---|
| `POST /api/public/stories`, `/visits`, `/errors` | web Worker only (service binding) | stories: idempotency key, Turnstile, 5 an hour per hashed address; no address is stored |
| `POST /api/errors`, `/errors/android` | any browser on hq, the Android app | limited per visitor and in total |
| `POST /api/auth/*` | everybody | only sign-in, code, recovery code and sign-out exist; 5 tries in 15 minutes |
| `GET /api/heartbeat` | everybody | age of the last run, nothing else |
| `GET /api/v1/overview?days=30&app=` | owner | one request per screen |
| `GET /api/v1/stories`, `GET/PATCH/DELETE /stories/:id` | owner | deleting is for good |
| `GET/PUT /api/v1/site`, `POST /site/publish`, `/site/revert` | owner | revert publishes the older version as a new one |
| `GET /api/v1/alerts`, `/history`, `GET/PUT /settings` | owner | |
| `/api/v1/sessions`, `/api/v1/security/*` | owner | devices, password, authenticator, recovery codes |
| `GET /api/android/release`, `/release/:versionCode` | public, 60 downloads per visitor and hour | the newest version of the Android app and its file, which goes on where a download broke |
| `POST/DELETE /api/v1/devices` | owner's phone | push address |
| `GET /api/v1/apps/:slug/accounts`, `/organizations`, `/audience` | owner | passed through, never stored |
| `GET /api/v1/apps/:slug/organizations/:id`, `/events` | owner | one business and what happened in it; passed through, never stored |
| `GET /api/v1/apps/:slug/details` | owner | second read of the page of an app: the app's own numbers, GitHub, visits on the site |
| `POST /api/v1/apps/:slug/actions` | owner, fresh code | idempotency key |
| `GET /api/ops/v1/health`, `/totals`, `/details`, `/accounts`, `/organizations`, `/organizations/:id`, `/organizations/:id/events`, `/audience`, `POST /actions` | lives in CatatKerja and CatatSaldo | secret per app, compared in constant time |

Errors have one shape: `{ "error": { "code", "message", "field?" } }`, message in plain Indonesian. The Android app sends
`X-App-Version`; below `MIN_APP_VERSION` it gets `426` and shows only the way to the next version. Answers carry `x-build`, so an open tab loads the
new version at its next navigation, but not over unsaved words.

### Details of an app
- The app sends sections of numbers with its own keys and labels. hq draws the keys it knows and shows any other plainly, so
  an app can add a number without a release of hq. `null` is "no such number"; it is shown as `–`, never as 0. No amount,
  salary, selfie, place or wallet is ever in them, nor in the labels of the history.
- hq asks for them beside the overview, never after it, and the first HTML does not wait for them.
- An app that does not answer leaves `sections` empty and `silent: true`; the rest of the page still comes.
- What GitHub knows is read by the hourly job, never during a request. Downloads count the files people install, per system
  (`server/download-files.ts`); signatures, checksums and update lists are left out. Views and clones are kept per day,
  because GitHub forgets them after 14. New downloads are the difference of two stored days, so a week has to pass first.
- A click on a link to an app's code is stored under `<path>#repo` in `site_visits_daily`.

### Actions on people and businesses
1. The screen makes one `Idempotency-Key` when its dialog opens and keeps it for every retry. Freezing, disabling and deleting
   also need the name typed. Every action needs a code that was not used before.
2. hq writes the audit row first: that row claims the key. The same key again gives the first answer; another body with the
   same key is a `409`.
3. The app gets 15 s. No answer means **unknown**, not failed: the row stays `pending` and the same key may be sent again for
   10 minutes. The app keeps the key as well, so nothing happens twice.
4. Reads get 5 s and one retry. Actions are never retried by themselves.

CatatKerja and CatatSaldo apply their own rules and write their own audit line. A business of CatatKerja must be frozen before
it can be deleted.

## Jobs
One cron trigger every five minutes (`monitor/jobs.ts`). A failing job never stops the others.

| When | What |
|---|---|
| every run | health of CatatKerja and CatatSaldo, waiting alerts, heartbeat, backup if due |
| every hour | GitHub, Cloudflare use, Play (once a day), old visitor hashes and errors, copy of the snapshot to KV, totals of the apps |

Alerts: an app down twice in a row; server errors of an app above 2% and above three times its own usual level, from 100
requests an hour on; use above 80% of the plan; a failed build; a new error; a review of one to three stars; a job that failed
twice in a row; a security change; a new story. Each is told once per channel (Telegram, push) when it opens and once when it
is over, through the queue. Quiet hours and switches per kind are in Pengaturan; security alerts ignore quiet hours.

hq cannot report its own silence, so `ops/heartbeat/` runs on another server and tells Telegram when the last run is older
than 15 minutes.

Play: rates and top crashes from the Reporting API, reviews of the last week from the Publisher API, installs and rating from
the monthly reports in Cloud Storage. Each number is kept under the day Google says it runs to. Never run against Google yet:
the first real run must show that the names of the report files are right (`play_report_missing` in the log if not).

## Android app
- Layers: `api` (Ktor, models that a test compares with `openapi.json`), `auth`, `data` (Room keeps the last answer of each
  screen), `control`, `push`, `widget`, `ui`. No backup of app data; the token is sealed with a Keystore key.
- People and businesses are only in memory. Offline their lists say so instead of showing old names.
- Links `badrylabs-hq://open/<place>/<value>` lead notifications and widgets to one place, always through the fingerprint
  lock. `story/<id>/answer` goes on to WhatsApp or mail.
- Push messages hold data only (`PushData` in the contract), so the app draws them. An address that Google calls dead is
  removed. A story push holds no text: the app shows it after it fetched the story, and hides it on a locked phone.
- "Diamkan 1 jam" silences one app on this phone only.
- Widgets read Room and never ask the server. They are drawn again after a refresh, a push, a sign-out and every 30 minutes.
- A crash waits in a file and goes to `/api/errors/android` at the next start, where it becomes an alert like any new error.
  It holds the kinds of the exceptions and the place in the code, never a message or the cause of an `HqException`: those can
  quote names. The code is not obfuscated, so the place can be read as it is.
- The app asks hq for its next version at every start and every refresh in the background, loads it on the owner's tap and
  hands it to the phone's installer (`update`). Nothing is loaded before that tap. A build below `MIN_APP_VERSION` shows
  nothing but this. Why there is no store: `docs/adr/0003-android-without-a-store.md`.
- From 840 dp a list stays beside its detail; from 768 dp the wide layout.
- The buttons of the web dashboard and the app cannot drift apart: `apps/android/test/actions.test.ts` writes
  `web-actions.json` and a Kotlin test reads it (`bunx vitest run apps/android/test/actions.test.ts -u` rewrites it).
  `details.test.ts` does the same for the names, groups and order of the numbers of an app (`web-details.json`).
- The details of an app are a second read beside the overview, so a silent app leaves the rest of its page standing.

## Backup and restore
Every night the whole database goes to R2 as one compressed file, kept 30 days. Left out: sessions and other short-lived
rows, push addresses and errors. To restore into an empty database:

```sh
cd packages/db && bun scripts/restore.ts <file.json.gz> [--persist-to <dir> | --remote]
```
It applies the migrations, refuses a damaged or empty file and a database that holds rows. Rehearsed locally by
`bun run e2e:ops`; `--remote` was never run. After a restore the owner signs in again and the phones register again.

## Patterns that are required
| Risk | Pattern | Test that proves it |
|---|---|---|
| Double tap on Kirim, retried action | idempotency key | same key twice and at once: one effect |
| Alert lost or sent twice | outbox row in the same batch, sent by a queue with dedup | Telegram down: row waits, then arrives once |
| Slow or dead app API | timeout 5 s, one retry on reads, last value with its time | stub that hangs |
| Spam | Turnstile, rate limit, length limits | 100 posts in a row |
| Stolen phone or session | revoke per device, fresh TOTP for actions | revoked token gets 401 |
| Error reports from strangers | cleaned, one row per kind, limits per visitor and in total | no address, typed text or query is stored |
| Strange scripts | CSP on both apps, with a nonce in hq and hashes on the site; Turnstile is the only other host | browser tests fail on a violation |
| Migration on a live system | expand, then contract | the previous version works on the new schema |

Left out: CQRS, event sourcing, more services, sharding. One person uses hq and the volume is small.

## Secrets
`cf workers secrets update <NAME> --worker badrylabs-hq`, `.dev.vars` locally (git-ignored), GitHub Actions secrets for
deploys. Names and what each is for are in `apps/hq/.dev.vars.example`; web holds none. The key that signs the
Android app is `~/.badrylabs/hq-release.jks` on the owner's Mac, with its password in the Keychain (`badrylabs-hq-keystore`),
and a copy of the file is on the owner's SSD, outside every repository. Values never appear in the repo, logs or briefs.

Without its key a source is off and says so on the screen. Only `BETTER_AUTH_SECRET` is needed to start, and
`TURNSTILE_SECRET_KEY` to take stories.
