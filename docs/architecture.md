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
The public site must stay tiny and hold no secret. It can only read the published snapshot (KV) and hand a story or a
visit to hq through a service binding. Everything with accounts, data and jobs is in hq. See `adr/0001`.

## Stack
| Part | Choice |
|---|---|
| Web framework | TanStack Start and Router on Cloudflare Workers (`@cloudflare/vite-plugin`), React 19 |
| Data in the browser | TanStack Query; lists TanStack Table and Virtual; forms TanStack Form; debounce TanStack Pacer; shortcuts TanStack Hotkeys |
| API | Hono with `@hono/zod-openapi`, mounted in hq as a Start server route `/api/$`; typed client for web, OpenAPI for Android |
| Validation | Zod 4 in `packages/contract`, one source for web, API and Android models |
| Data | D1 (`--location apac`, read replication through the Sessions API), Drizzle |
| Sign-in | Better Auth: password, TOTP, recovery codes; cookie on the web, bearer token in the Android app |
| Style | Tailwind CSS v4 with tokens from `packages/ui`; shadcn/ui parts in hq only |
| Motion on the site | GSAP (ScrollTrigger, MotionPath, SplitText, DrawSVG, CustomBounce, Observer, Inertia), Planck for the jar, both loaded late; see `motion.md` |
| Android | Kotlin, Compose, Navigation 3, Ktor client, Room, DataStore, WorkManager, Glance, FCM, Crashlytics |
| Checks | Biome, TypeScript, Vitest (Workers pool), Playwright with axe, Gradle lint and unit tests |

Versions on 2026-12-29: `@tanstack/react-start` 1.170.3, `react-router` 1.172.1, `react-query` 5.109.0, `react-form` 1.33.6,
`react-table` 9.3.8, `hono` 5.0.6, `better-auth` 1.7.32, `wrangler` 4.177.0, `zod` 4.6.7, `tailwindcss` 4.3.5, `vitest` 5.1.2,
`gsap` 3.15.1, `planck` 1.5.1, Compose BOM 2026.12.00, AGP 9.5.3, Navigation 3 1.2.2, Room 2.8.5, Glance 1.2.0, Ktor 3.6.3,
Firebase BOM 35.3.0. Take the newest stable release when a package is added, and read its docs first
(`bunx @tanstack/intent@latest list`).

## How the site stays fast
1. HTML comes from the edge: rendered from the KV snapshot, kept in the Workers cache, refreshed in the background.
   Publishing writes a new snapshot version, and the version is part of the cache key.
2. The site sends no React to the browser: an empty hydrated page weighs 110 KB. Components render on the server only, and
   behaviour is plain TypeScript in `apps/web/src/client/`. Pages are real documents, joined by cross-document view
   transitions and the back/forward cache. The first paint needs no JavaScript. The B, the ball and the headline are HTML and inline SVG; the heading is the LCP.
3. Motion code loads after the first paint. The jar physics loads when CatatSaldo is one screen away.
4. Animations change only `transform`, `opacity` and `clip-path`. No layout reads while scrolling: stations are measured
   once and again on resize.
5. Pictures are AVIF with WebP behind it, with fixed sizes. Product screens are real screens, not redrawn ones.
6. Budgets (gzip): first load JS 90 KB, motion 75 KB, physics 60 KB, CSS 20 KB, fonts 60 KB. CI fails above them.

## Data (D1)
`apps` (slug, order, visibility, texts id/en, link, ops binding) · `site_versions` (snapshot JSON, published at) · `stories`
(text, name, contact, state, idempotency key) · `site_visits_daily` (day, path, visitors, clicks) · `visit_seen` (daily
salted hash, emptied every night) · `health_checks` · `daily_metrics` (app, day, metric, value) · `events` (kind, app, time,
detail) · `alerts` (key, opened, closed, sent) · `devices` (FCM token) · `audit_log` · `settings` · Better Auth tables.
Every table that is filtered or sorted by time has an index on it.

## API
| Path | Who | Notes |
|---|---|---|
| `POST /api/public/stories` | web Worker only (service binding) | idempotency key, rate limit per hashed IP, Turnstile |
| `POST /api/public/visits` | web Worker only | no cookie, no IP stored |
| `GET /api/v1/overview?days=30&app=` | owner | line, events, per app status, one request per screen |
| `GET/PATCH /api/v1/stories`, `/stories/:id` | owner | |
| `GET/PUT /api/v1/site`, `POST /api/v1/site/publish`, `POST /api/v1/site/revert` | owner | |
| `GET /api/v1/alerts`, `PUT /api/v1/settings` | owner | |
| `POST/DELETE /api/v1/devices` | owner's phone | FCM token |
| `GET /api/v1/apps/:slug/accounts`, `/organizations` | owner | passed through, never stored |
| `POST /api/v1/apps/:slug/actions` | owner, fresh TOTP | idempotency key, audit row before and after |
| `GET /api/ops/v1/health`, `/totals`, `/accounts`, `/organizations`, `POST /actions` | lives in CatatKerja and CatatSaldo | secret per app, compared in constant time |

Errors have one shape: `{ "error": { "code", "message", "field?" } }`, message in plain Indonesian. The Android app sends its
version; an outdated one gets `426` with a link to Play.

## Patterns that are required
| Risk | Pattern | Test that proves it |
|---|---|---|
| Double tap on Kirim, retried action | idempotency key | same key twice and at once: one effect |
| Alert lost or sent twice | outbox row in the same batch, sent by a queue with dedup | Telegram down: row waits, then arrives once |
| Slow or dead app API | timeout 5 s, one retry on reads, last value with its time | stub that hangs |
| Spam | Turnstile, rate limit, length limits | 100 posts in a row |
| Stolen phone or session | revoke per device, fresh TOTP for actions | revoked token gets 401 |
| Migration on a live system | expand, then contract | the previous version works on the new schema |

Left out: CQRS, event sourcing, more services, sharding. One person uses hq and the volume is small.

## Secrets
`wrangler secret` per Worker, `.dev.vars` locally (git-ignored), GitHub Actions secrets for deploys, `keystore.properties`
outside git. Names are listed in `apps/*/.dev.vars.example`; values never appear in the repo, logs or briefs.
