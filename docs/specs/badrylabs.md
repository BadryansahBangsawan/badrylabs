# badry.labs

**Goal:** people who land on badrylabs.com understand in five seconds what badry.labs makes, play with it, and write to
Badry. The owner runs the site and all apps from one dashboard, on the web and in an Android app.
**Status:** approved 2026-12-29 (site, dashboard, contact form, 404, all pictures in `design/`). Built and tested locally on
2026-12-30 except milestone 6; site and dashboard are live since that day. A ticked box was checked by the lead; an open one
says what is missing.

A box is about the code and a local run unless it says otherwise.

Read with: `docs/architecture.md`, `docs/motion.md`, `docs/design-system.md`, `docs/plan.md` (who builds what, in order).

## Decisions
- One product, one repo: public site, dashboard ("hq") and Android app. The dashboard idea was called CatatPusat before.
- Domain `badrylabs.com`; dashboard on `hq.badrylabs.com`. Both are set in `cloudflare.config.ts`; no `workers.dev` address.
- Site idea: the upper ember dot of the B logo falls out and rolls through every product, becoming a part of each one.
  It ends as the dot in the wordmark. While it is out, the B in the top bar has an empty hole.
- Contact: form ("Ngobrol"), Instagram DM @badry.labs, WhatsApp wa.me/6285244304050 (the owner chose to show it).
  The contact links live in the dashboard settings, not in code.
- Extras the owner picked: push notifications, Android widgets, English version, optional sound (off at first).
- Agents at build time run headless. Everything people see or that moves is built by Claude Opus at medium effort (up
  to four sessions). Claude Sonnet at medium effort (up to five) builds the rest and never touches styling, motion or
  Compose UI.
- Honest status per app: CatatKerja live (web, Google Play, desktop), Pairdraw released, CatatSaldo and Awet "Segera",
  CatatBerkas "Lagi dibangun". Never invent users, ratings, clients or reviews.
- CatatBerkas has no server (backup goes to the user's own Drive): the dashboard shows only its store data.
- Pairdraw and Awet have no accounts: the dashboard shows release, stars and downloads from GitHub.
- The dashboard never reads or writes another app's database. It calls `/api/ops/v1` of CatatKerja and CatatSaldo; the
  app's own rules and audit log stay in force. Names and emails are fetched when needed and never stored here. Salaries,
  amounts, selfies and wallet contents are never requested.
- One owner account, sign-up closed, password plus TOTP and recovery codes. Destructive actions need the name typed and a
  fresh TOTP code.
- Numbers are counted per day in WIB; times, and the days that events are listed under, are in the viewer's zone.
- The Android app is in no store: the first install goes over a cable, then it offers and installs its own next version.

## Milestone 0: foundation
- [x] Bun workspace with `apps/web`, `apps/hq`, `packages/contract`, `packages/db`, `packages/ui`; both apps start with one
      command and build for Workers
- [x] Lint, format, types and tests run in one command and in GitHub Actions on every pull request
- [x] D1 `badrylabs` in `apac`, first migration, applied locally and remotely by documented commands
- [x] `/health` on both Workers returns version and commit
- [x] Deploy workflow: merge to `main` deploys both Workers after the checks; the rollback was tried once
- [x] An open tab notices a new version and reloads at the next navigation
- [x] Contract package: Zod schemas for every endpoint in `docs/architecture.md`, OpenAPI file generated from them
- [x] Tokens of `docs/design-system.md` as CSS variables, light and dark; fonts self-hosted, subset, preloaded

## Milestone 1: public site
- [x] All scenes of `design/situs/laptop` and `design/situs/hp`, at 390, 768, 1440 and 1920 wide
- [ ] The motion of `docs/motion.md`, every row of its table, with its budgets measured on a throttled phone (open: the
      frame budget holds in a throttled browser, on a real phone the 95th percentile is 25 ms)
- [x] Product pages `/catatkerja`, `/catatsaldo`, `/catatberkas`, `/pairdraw`, `/awet`; the CatatSaldo page follows its
      picture; the lead draws the other four in `design/situs.fig` and shows them to the owner before they are built, each
      with its own idea and no shared template
- [x] Without JavaScript every word, picture and link is there; with reduced motion nothing travels
- [x] Contact form: labels, error at the field, input kept after an error, locked while sending, sent state, works offline
      by telling so; rate limit and bot check; the same story sent twice arrives once
- [x] English under `/en/...`, `hreflang`, language switch in the footer remembers the choice; no automatic redirect
- [x] Sound off at first, switch in the footer, never plays before a tap
- [x] Title, description, canonical, Open Graph picture per page and language, sitemap, robots, structured data
      (Organization, SoftwareApplication), favicon set from the final logo
- [x] Privacy page in both languages that matches what is stored; 404 page
- [x] Visits counted without cookies and without storing IP addresses; clicks per app
- [x] LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 on a phone, server time p95 <= 200 ms, measured and written down: numbers
      in `docs/architecture.md`
- [x] Keyboard: every action of the ball also works with Enter, Space and arrow keys; visible focus

## Milestone 2: dashboard, watching
- [x] Sign-in with TOTP, recovery codes, rate limit, devices list, sign out everywhere; a second account cannot exist
- [x] Operations API in CatatKerja and CatatSaldo: health with version, totals, new and active accounts; wrong secret: 401
- [x] Every 5 minutes health and response time per app; every day a snapshot of the totals
- [x] GitHub: releases, stars, downloads and changes per day of the last 30 days (also feeds the line on the site)
- [ ] Telegram alert: app down twice in a row, errors rising, quota over 80%; sent once, and once when it is over (open: never sent for real)
- [ ] A check on bbserver, outside Cloudflare, reports when hq itself has not run for 15 minutes (open: not installed; tested with
      `bun run e2e:ops`)
- [x] Screens `aktivitas`, `satu-app`, `peringatan`, `riwayat`, `pengaturan`, `masuk`, `kode-masuk`, `server-mati`, `keadaan`,
      light and dark, phone and desktop
- [x] `situs`: visitors, clicks per app, order, status, texts and links of each app; Terbitkan is live within a minute
      and can be undone to the previous version
- [x] Story inbox: new, read, answered, archived; answer opens WhatsApp or mail; delete for good after a confirmation
- [x] Nightly export of D1 to R2, restored once into an empty database

## Milestone 3: Android app
- [x] Kotlin and Compose, every phone screen of `design/dasbor` including `android-*.png`, light and dark
- [ ] Sign-in with TOTP, token encrypted by the Keystore, fingerprint on opening, sign-out revokes the token (open: a real phone)
- [x] Last data visible offline with its time; clear message when an action needs the network
- [ ] Push: app down, back up, new story; opens the exact item; quiet hours; off per kind; token removed at sign-out (open:
      no message ever came through Google)
- [x] Widgets: numbers with the line, status, stories; update after a push and at most every 30 minutes otherwise
- [ ] Predictive back, large text, TalkBack, 48 dp targets, tablets get the wide layout (open: TalkBack was never switched on)
- [x] Baseline profile, R8, signed release; cold start under 1 s on the owner's phone (164 to 277 ms on 2027-01-01,
      sign-in page)
- [ ] Version 1 updated itself to version 2 with the session kept (open: the phone; done on the emulator)

## Milestone 4: control
- [x] CatatKerja businesses and users: search, filter, detail, change limits, freeze, activate, sign out, reset password
- [x] CatatSaldo users: search, sign out, disable, delete account, with the server parts this needs
- [x] Announcements: write once, choose apps, preview with the number of recipients, confirm, sent once
- [x] Freezing and deleting: name typed, fresh TOTP; the same request twice has one effect; logged here and in the app
- [x] The same actions in the Android app

## Details per app (approved 2026-12-30, drawings `design/dasbor/rincian-*`)
- [x] CatatKerja: clock-ins per day, corrections, features in use, businesses that need a look with the list behind each number
- [x] A business: its numbers, setup, storage, notes, and what happened in it by whom
- [x] CatatSaldo: families, shared wallets and goals, who comes back, versions in use
- [x] Pairdraw and Awet: downloads per version and system, visits of the repository and where they come from, issues, clicks from
      the site
- [x] No amount, salary, selfie or place is asked for; what an app does not know stays empty
- [x] The same in the Android app

## Milestone 5: store, cost, builds
- [ ] Crash and ANR rate from the Play Developer Reporting API; installs and rating with the date they run to (open: never ran
      against Google)
- [ ] Reviews of all apps in one list, read only (open: no drawing has such a list; each app's page shows its newest five)
- [ ] Cloudflare use against the plan limits; last GitHub build per app (open: the quota was never compared with Cloudflare's own page)

## Milestone 6: anonymous count in CatatSaldo
- [ ] At most one signal a day: app version and a random id that changes every month; can be switched off
- [ ] Privacy policy and Play data form match before the release that contains it

## Completeness
"Proven" holds only what was run. An empty cell stops a release (`app-completeness` gate).

| Part | Verdict | Where | Proven |
|---|---|---|---|
| Updates: hq reaches open tabs | must-have | M0 | 2026-12-30: `apps/hq/test/e2e/versi.spec.ts` |
| Updates: the Android app installs its own next version | must-have | M3 | 2026-12-31, on an emulator with a local hq: 1.0.0 updated itself to 1.1.0, still signed in; broken file, foreign key, no network and a no of the owner each say so and leave 1.0.0 working |
| Backup and restore | must-have | M2 | 2026-12-30, locally: `bun run e2e:ops` fills every table, exports, restores into an empty database, compares row by row |
| Silence of the monitor | must-have | M2 | 2026-12-30, locally: `bun run e2e:ops` stops the schedule and hq, one message each, one when it is back |
| Errors of site and hq reach the owner | must-have | M0 | 2026-12-30: `apps/hq/test/errors.test.ts`, `server-errors.test.ts`, up to the outbox |
| Errors of Android reach the owner | must-have | M3 | 2026-12-31: `CrashReportsTest` (kept, sent at the next start, no message in it) and `apps/hq/test/errors.test.ts` (one alert) |
| Rollback | must-have | M0, tried right after the first deploy | 2026-12-30, live: both Workers back to the version before and forward again; `/health` answered all the time, pages 200 on the old version, both versions mixed for about 35 s |
| Access, recovery, lost phone | must-have | M2, M3 | 2026-12-30: revoked device gets 401, recovery code and `owner:create --reset` tested |
| Spam in the contact form | must-have | M1 | 2026-12-30: 100 posts in a row, 5 stored (`apps/hq/test/site-api.test.ts`) |
| Privacy page, deletion of a story on request | must-have | M1, M2 | 2026-12-30: `apps/web/e2e/privasi.spec.ts`; deleted for good, only its id in the history |
| Change history | must-have | M4 | 2026-12-30: every action leaves a row in hq and in the app (`bun run e2e:ops`) |
| English, sound | proposal, approved | M1 | 2026-12-30: `apps/web/e2e/scenes.spec.ts`, `poles.spec.ts`; nobody has listened to the sound yet |
| Push, widgets | proposal, approved | M3 | parked: the owner lets site and dashboard go live before the Android app (2026-12-30) |
| Crash, installs, reviews, cost, builds, anonymous count | proposal, approved | M5, M6 | parked: the keys and milestone 6 come after the first release, agreed with the owner (2026-12-30) |
| Roles | not needed: one person | | |
| Payments | not needed: nothing is sold on the site | | |

## Not in this feature
- Prices, testimonials and client work: the clients have not agreed.
- Blog. Answering Play reviews (stays in Play Console). Revenue. iOS.

## Needed from the owner
| What | For | When |
|---|---|---|
| Buy `badrylabs.com`, add it to the Cloudflare account that holds the apps | going live | end of M1 |
| Telegram bot token and chat | alerts | M2 |
| Firebase project (push) | Android | M3 |
| Service account with Play access: "View app information" (Global) and "Reply to reviews", and the name of the reports bucket | crash, installs, reviews | M5 |
| Phone on the cable, once | first install of the Android app | M3 |
