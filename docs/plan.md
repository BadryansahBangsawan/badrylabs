# Build plan

**Now (2027-01-01):** the site is live on https://badrylabs.com, the dashboard on https://hq.badrylabs.com, and version 1.0.0 of
the Android app is out, offered by hq. The owner's phone has 0.9.0 and has not signed in yet. What each open box still needs is
in `docs/specs/badrylabs.md`.

## Open pieces
| Piece | Who | Needs |
|---|---|---|
| First deploy | lead | steps 6 and 7 of the list below |
| Frames of the site on a real phone: 25 ms at the 95th percentile, 16.7 wanted | Opus | |
| First update of the Android app on the owner's phone (step 4 below) | lead | the owner signs in inside the app and taps `Pasang` |
| On the owner's phone: scrolling, fingerprint, TalkBack, widgets, a crash report that arrives | lead | the owner signed in inside the app, the phone connected |
| `ops/heartbeat` on bbserver | lead | hq live, Telegram bot |
| Anonymous count in CatatSaldo (milestone 6) | Sonnet | after the first deploy |

## Waiting for the owner
1. Telegram bot. Later: Firebase project, Play service account (numbers of the apps that are in Play).
2. Listening to the six sounds, reading the privacy page.

## First Android release, in this order
1. Done 2026-12-31. Merge pull request 11 when its checks are green; see that hq is live and answers `/api/android/release`.
2. Installed 2027-01-01, sign-in open. Build number 1 by hand with the release key and `-Phq.versionCode=1
   -Phq.versionName=0.9.0`, install it with adb, sign in. The phone asks for a yes on its screen and waits ten seconds for it.
3. Done 2026-12-31. `bun run release:android` on `main`: that is 1.0.0, number 2.
4. The phone offers 1.0.0; install it from inside the app. Still signed in, notification seen. If the phone refuses: ADR 0003.
5. On the phone: scrolling, fingerprint, TalkBack, widgets, a crash report. Write the proof into the spec. Cold start is
   done: 164 to 277 ms in five starts, on the sign-in page.

## First deploy, in this order
1. Resources: made on 2026-12-30 in the account that holds the apps, all in APAC. Their ids are in
   `packages/db/src/database.ts` and both `cloudflare.config.ts`; `scripts/database.test.ts` checks that they agree.
2. GitHub: secrets and variable are set. The token is `badrylabs-deploy (GitHub Actions)` in the Cloudflare account.
3. Secrets of hq, before its first deploy, because it does not start without `BETTER_AUTH_SECRET`. That one is also in the
   Keychain of the owner's Mac (`badrylabs-hq`): `owner:create` needs it.
4. Pull request, all checks green, merge. The workflow migrates, deploys hq, then web. Done on 2026-12-30; hq needed `force`
   once, because the Worker that held its secrets was made through the API. The zone redirects to HTTPS, takes TLS 1.2 and up,
   and has Cloudflare's Web Analytics switched off: its script breaks our security policy, and hq counts visits itself.
5. `owner:create --remote`, then publish the site once from hq, so the snapshot exists. Done on 2026-12-30. Password,
   authenticator address and recovery codes are in the same Keychain entry group, `badrylabs-hq`.
6. Prove it live: `/health` on both, a story, an alert, sign-in, the first backup restored into an empty database, a rollback
   and back. Write it in the completeness table. Done: `/health`, the rollback, sign-in and
   sign-out.
7. HSTS. Repository private again: Actions runs only while it is public (billing).

Both apps are connected since 2026-12-30: their operations APIs are live, the same secrets are in hq and in the owner's Keychain
(`badrylabs-hq`). The old dashboard of CatatKerja (`/platform`) is gone since 2026-12-31; hq also changes the limits of a business.

## Known limits
- hq cannot tell "not connected" from "does not answer" apart: one error code.
- If the secret of an app is removed between an action without an answer and its retry, hq records it as failed.
- The plan limits in `monitor/plan.ts` assume Workers Paid.
- Offline, a part of the dashboard whose code was not loaded yet ends in the browser's own error page.
- A control reached with Tab can stop behind the dock on a short window.
- CatatSaldo shows a disabled person "Server sedang bermasalah" until its app knows the answer `423`.
- CatatSaldo has readers built on real notifications for GoPay, GoPay Merchant and BTN only; other banks go through a general
  one. Its page shows examples of others.
- The drawings of the product pages still show what the pages correct: how kasbon is taken off, the systems Pairdraw runs on and
  how it is opened the first time.
- The installers of Pairdraw for Windows and Linux were never opened on those systems for this site; the words about the first
  start follow from their missing signature.
- Seen once on the emulator and not again: a crash inside Compose while a story was being deleted. Such a crash now becomes an alert.

## How pieces are built
Headless sessions, one git worktree each (`.worktrees/<name>`), one piece per brief in `.briefs/` (not in git), a fresh session
per brief. At most four Claude Opus and five Claude Sonnet, all at effort medium. The Mac has 16 GB: look at `memory_pressure`
before each start, or tests time out for no reason of their own.

Gate before a merge:
1. Every item of the brief has evidence, and the lead repeated the checks on the merged tree.
2. The lead read the diff and looked at pictures next to the drawing, phone and laptop.
3. Lint, types, tests, browser tests and budgets pass.
4. Boxes in the spec ticked, proof written in its completeness table.

## Done
- [x] Design of site, dashboard, form, 404, widgets and notifications (2026-12-29)
- [x] Foundation, contract, database, CI files
- [x] Site: all scenes, the ball, form, 404, privacy, English, sound
- [x] hq: sign-in, watching, alerts, backup, site editor, inbox, control, store data
- [x] Android: all screens, control, push, widgets, crash reports, signing
- [x] Operations APIs of CatatKerja and CatatSaldo on their branches, proven together with hq (`bun run e2e:ops`)
- [x] Product pages
- [x] Site and hq live
- [x] Details per app and per business in hq
- [x] The same details in the Android app
- [x] The Android app updates itself, without a store (`docs/adr/0003-android-without-a-store.md`)
- [ ] Android app on the owner's phone
- [ ] Anonymous count in CatatSaldo
