# CatatPusat

**Goal:** the owner sees in one place whether CatatKerja, CatatSaldo and CatatBerkas work and are used, hears about
trouble first, and manages accounts and businesses from there.
**Status:** draft

## Decisions
- Name `CatatPusat` is a working title; the owner may change it before the first deploy.
- TanStack Start on one Cloudflare Worker, own D1 (`--location apac`), Drizzle, Better Auth: same platform as the apps.
- One account, sign-up closed, password plus TOTP with recovery codes: this login can change real customer data.
- Each app exposes a small versioned operations API (`/api/ops/v1`) reached through a Worker service binding and a
  separate secret per app. CatatPusat never reads or writes another app's database: the app's own rules and audit
  stay in force. CatatKerja reuses the logic behind its existing `/api/platform/*` console.
- The app registry is data: CatatBerkas shows "Belum rilis" and connects when its server has the operations API.
- Totals are stored; names, emails and business names are fetched on demand and never stored. Salaries, amounts,
  selfies and wallet contents are never requested.
- One series per chart. Three app hues failed the colour-blind check (deutan delta E 1.3), so the total is drawn in ink,
  an app's own chart in its brand colour, and apps are always told apart by logo and name.
- Days are counted in WIB, as the CatatKerja console does; times are shown in the viewer's zone with its name.
- Look: the owner picked direction B, "one timeline", on 2026-12-29 after rejecting a card-and-sidebar design. White or
  near-black page, Geist, one huge number per screen, a chart from edge to edge with events pinned on the line, no
  sidebar and no cards. Screens: `design/catatpusat.fig`, pages "Layar terang" and "Layar gelap"; pictures in
  `design/layar/`.
- The app switcher at the top (Semua, then one logo per app) filters every screen; there is no separate app menu. On
  Pengumuman it also chooses who receives the message.
- Navigation is a floating dock: Aktivitas, Pengguna, Pengumuman, Riwayat. Peringatan opens from the bell, Pengaturan
  from the avatar.

## Milestone 1: monitoring that can be trusted
- [ ] Sign-in with TOTP, recovery codes, rate limit, log out everywhere; a second account cannot be created
- [ ] Operations API in CatatKerja and CatatSaldo: health with version, account totals, new accounts per day, active
      users per day, week and month; a wrong or missing secret gets 401
- [ ] Every 5 minutes: health and response time per app; every day: a snapshot of the totals
- [ ] Server errors and requests per app from Cloudflare analytics
- [ ] Telegram alert when an app is down twice in a row, when errors rise, and once when it recovers; sent once
- [ ] A check on bbserver, outside Cloudflare, sends Telegram when CatatPusat itself has not run for 15 minutes
- [ ] Aktivitas for all apps and for one app, phone and desktop, light and dark, with server down, loading, first day,
      error, stale and offline states
- [ ] Events on the chart (outage, release, review, failed build) open their detail by tap, hover and keyboard
- [ ] Peringatan and Pengaturan: Telegram switches per alert, devices signed in, recovery codes, theme, version
- [ ] Nightly export of D1 to R2, restored once into an empty database
- [ ] `/health`, version in Pengaturan, CI (types, lint, tests, build), rollback command tried

## Milestone 2: control
- [ ] Businesses and users of CatatKerja: search, filter, detail, freeze, activate, disable, sign out, reset password
- [ ] Users of CatatSaldo: search, sign out, disable, delete account; the server parts this needs
- [ ] Announcements: write once, choose apps, preview the message and the number of recipients,
      confirm, send once
- [ ] Deleting or freezing asks for the name and a fresh TOTP code; the same request sent twice has one effect
- [ ] Change history: who, what, which app, when; the app's own audit log records it as well

## Milestone 3: store, cost and builds
- [ ] Crash and ANR rate and top errors from the Play Developer Reporting API
- [ ] Installs, uninstalls and rating from the Play report files, marked with the date they run to (3 to 7 days late)
- [ ] Play reviews of all apps in one list, read only
- [ ] Cloudflare usage per app against the plan limits, with a warning at 80%
- [ ] Last GitHub build per app

## Milestone 4: anonymous count in CatatSaldo
- [ ] The app sends at most one signal a day with app version and a random ID that changes every month; can be
      switched off; nothing about money
- [ ] Privacy policy and the Play data form match it before the release that contains it

## Completeness
| Part | Verdict | Where | Proven |
|---|---|---|---|
| Updates: deploy reaches the open page | must-have | Milestone 1: old tab reloads after a deploy | |
| Backup and restore | must-have | Milestone 1 | |
| Silence of the monitor | must-have | Milestone 1: stop the schedule, a message arrives | |
| Errors of CatatPusat itself reach the owner | must-have | Milestone 1 | |
| Rollback | must-have | Milestone 1 | |
| Access and recovery | must-have | Milestone 1 | |
| Change history | must-have | Milestone 2 | |
| Crash, installs, rating, reviews, cost, builds | proposal, approved | Milestone 3 | |
| Anonymous count | proposal, approved | Milestone 4 | |
| Release status in Play | declined by the owner | | |
| Roles | not needed: one person | | |

## Not in this feature
- Revenue: no payments were checked in these apps.
- Release status in Play review: not picked.
- Answering reviews: stays in Play Console.
