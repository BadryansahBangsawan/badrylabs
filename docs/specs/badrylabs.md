# badry.labs

**Goal:** people who land on badrylabs.com understand in five seconds what badry.labs makes, play with it, and write to
Badry. The owner runs the site and all apps from one dashboard, on the web and in an Android app.
**Status:** approved 2026-12-29 (site, dashboard, contact form, 404, all pictures in `design/`). Built: nothing yet.

Read with: `docs/architecture.md`, `docs/motion.md`, `docs/design-system.md`, `docs/plan.md` (who builds what, in order).

## Decisions
- One product, one repo: public site, dashboard ("hq") and Android app. The dashboard idea was called CatatPusat before.
- Domain `badrylabs.com`; dashboard on `hq.badrylabs.com`. The owner buys the domain. Until then: `workers.dev`.
- Site idea: the upper ember dot of the B logo falls out and rolls through every product, becoming a part of each one.
  It ends as the dot in the wordmark. While it is out, the B in the top bar has an empty hole.
- Contact: form ("Ngobrol"), Instagram DM @badry.labs, WhatsApp wa.me/6285244304050 (the owner chose to show it).
  The contact links live in the dashboard settings, not in code.
- Extras the owner picked: push notifications, Android widgets, English version, optional sound (off at first).
- Agents at build time run headless. Everything people see or that moves is built by Claude Opus at medium effort (up
  to three sessions). Claude Sonnet at medium effort (up to five) builds the rest and never touches styling, motion or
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
- Days are counted in WIB; times are shown in the viewer's zone with its name.
- Android app goes out through Google Play internal testing: updates arrive by themselves and no public listing is needed.

## Milestone 0: foundation
- [ ] Bun workspace with `apps/web`, `apps/hq`, `packages/contract`, `packages/db`, `packages/ui`; both apps start with one
      command and build for Workers
- [ ] Lint, format, types and tests run in one command and in GitHub Actions on every pull request
- [ ] D1 `badrylabs` in `apac`, first migration, applied locally and remotely by documented commands
- [ ] `/health` on both Workers returns version and commit
- [ ] Deploy workflow: merge to `main` deploys both Workers after the checks; the rollback command was tried once
- [ ] An open tab notices a new version and reloads at the next navigation
- [ ] Contract package: Zod schemas for every endpoint in `docs/architecture.md`, OpenAPI file generated from them
- [ ] Tokens of `docs/design-system.md` as CSS variables, light and dark; fonts self-hosted, subset, preloaded

## Milestone 1: public site
- [ ] All scenes of `design/situs/laptop` and `design/situs/hp`, at 390, 768, 1440 and 1920 wide
- [ ] The motion of `docs/motion.md`, every row of its table, with its budgets measured on a throttled phone
- [ ] Product pages `/catatkerja`, `/catatsaldo`, `/catatberkas`, `/pairdraw`, `/awet`; the CatatSaldo page follows its
      picture; the lead draws the other four in `design/situs.fig` and shows them to the owner before they are built, each
      with its own idea and no shared template
- [ ] Without JavaScript every word, picture and link is there; with reduced motion nothing travels
- [ ] Contact form: labels, error at the field, input kept after an error, locked while sending, sent state, works offline
      by telling so; rate limit and bot check; the same story sent twice arrives once
- [ ] English under `/en/...`, `hreflang`, language switch in the footer remembers the choice; no automatic redirect
- [ ] Sound off at first, switch in the footer, never plays before a tap
- [ ] Title, description, canonical, Open Graph picture per page and language, sitemap, robots, structured data
      (Organization, SoftwareApplication), favicon set from the final logo
- [ ] Privacy page in both languages that matches what is stored; 404 page
- [ ] Visits counted without cookies and without storing IP addresses; clicks per app
- [ ] LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 on a phone, server time p95 <= 200 ms, measured and written down
- [ ] Keyboard: every action of the ball also works with Enter, Space and arrow keys; visible focus

## Milestone 2: dashboard, watching
- [ ] Sign-in with TOTP, recovery codes, rate limit, devices list, sign out everywhere; a second account cannot exist
- [ ] Operations API in CatatKerja and CatatSaldo: health with version, totals, new and active accounts; wrong secret: 401
- [ ] Every 5 minutes health and response time per app; every day a snapshot of the totals
- [ ] GitHub: releases, stars, downloads and changes per day of the last 30 days (also feeds the line on the site)
- [ ] Telegram alert: app down twice in a row, errors rising, quota over 80%; sent once, and once when it is over
- [ ] A check on bbserver, outside Cloudflare, reports when hq itself has not run for 15 minutes
- [ ] Screens `aktivitas`, `satu-app`, `peringatan`, `riwayat`, `pengaturan`, `masuk`, `kode-masuk`, `server-mati`, `keadaan`,
      light and dark, phone and desktop
- [ ] `situs`: visitors, clicks per app, order, status, texts and links of each app; Terbitkan is live within a minute
      and can be undone to the previous version
- [ ] Story inbox: new, read, answered, archived; answer opens WhatsApp or mail; delete for good after a confirmation
- [ ] Nightly export of D1 to R2, restored once into an empty database

## Milestone 3: Android app
- [ ] Kotlin and Compose, every phone screen of `design/dasbor` including `android-*.png`, light and dark
- [ ] Sign-in with TOTP, token encrypted by the Keystore, fingerprint on opening, sign-out revokes the token
- [ ] Last data visible offline with its time; clear message when an action needs the network
- [ ] Push: app down, back up, new story; opens the exact item; quiet hours; off per kind; token removed at sign-out
- [ ] Widgets: numbers with the line, status, stories; update after a push and at most every 30 minutes otherwise
- [ ] Predictive back, large text, TalkBack, 48 dp targets, tablets get the wide layout
- [ ] Baseline profile, R8; cold start under 1 s on the owner's phone; signed bundle in Play internal testing; version 1
      updated to version 2 with the session kept

## Milestone 4: control
- [ ] CatatKerja businesses and users: search, filter, detail, freeze, activate, sign out, reset password
- [ ] CatatSaldo users: search, sign out, disable, delete account, with the server parts this needs
- [ ] Announcements: write once, choose apps, preview with the number of recipients, confirm, sent once
- [ ] Freezing and deleting: name typed, fresh TOTP; the same request twice has one effect; logged here and in the app
- [ ] The same actions in the Android app

## Milestone 5: store, cost, builds
- [ ] Crash and ANR rate from the Play Developer Reporting API; installs and rating with the date they run to
- [ ] Reviews of all apps in one list, read only
- [ ] Cloudflare use against the plan limits; last GitHub build per app

## Milestone 6: anonymous count in CatatSaldo
- [ ] At most one signal a day: app version and a random id that changes every month; can be switched off
- [ ] Privacy policy and Play data form match before the release that contains it

## Completeness
| Part | Verdict | Where | Proven |
|---|---|---|---|
| Updates: web reaches open tabs, Android through Play | must-have | M0, M3 | |
| Backup and restore | must-have | M2 | |
| Silence of the monitor | must-have | M2: stop the schedule, a message arrives | |
| Errors of site, hq and Android reach the owner | must-have | M0 web, M3 Android (Crashlytics) | |
| Rollback | must-have | M0 | |
| Access, recovery, lost phone | must-have | M2, M3: revoke the device on the web | |
| Spam in the contact form | must-have | M1: 100 posts in a row, no more than the limit arrive | |
| Privacy page, deletion of a story on request | must-have | M1, M2 | |
| Change history | must-have | M4 | |
| Push, widgets, English, sound | proposal, approved | M1, M3 | |
| Crash, installs, reviews, cost, builds, anonymous count | proposal, approved | M5, M6 | |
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
| Firebase project (push, Crashlytics) | Android | M3 |
| New app in Play Console, package `com.badrylabs.hq` | Android release | M3 |
| Service account with Play reporting access | crash, installs, reviews | M5 |
