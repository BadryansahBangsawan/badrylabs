# Build plan

**Now (2026-12-30):** the site is live on https://badrylabs.com and the dashboard on https://hq.badrylabs.com, without the
Android app (the owner's choice). The Android app and the operations APIs of CatatKerja and CatatSaldo are built and tested
locally. The owner has an account and the first version is published. What each open box still needs is
in `docs/specs/badrylabs.md`.

## Open pieces
| Piece | Who | Needs |
|---|---|---|
| New pictures of the scenes in hq and Android (`situs/*.webp`): four still show the old CatatBerkas tile in their top bar | lead | the product pages live |
| First deploy | lead | steps 6 and 7 of the list below |
| Frames of the site on a real phone: 25 ms at the 95th percentile, 16.7 wanted | Opus | |
| Speed of the Android app on the owner's phone: cold start, scrolling | lead | the phone connected, the owner's yes to install |
| `ops/heartbeat` on bbserver | lead | hq live, Telegram bot |
| Anonymous count in CatatSaldo (milestone 6) | Sonnet | after the first deploy |

## Waiting for the owner
1. Telegram bot, GitHub token. Later: Firebase project, Play app and upload key, Play service account.
2. A yes to release CatatKerja and CatatSaldo with their operations API: both hold real people's data.
3. Listening to the six sounds, reading the privacy page.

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

After that, with the owner's yes, the two apps:
1. CatatKerja (`feat/ops-actions`): secret `OPS_API_SECRET`, migrations `0040` and `0041` **before** the merge to `main`,
   because its CI deploys on `main`.
2. CatatSaldo (`feat/ops-actions`): secret `OPS_SECRET`, migrations `0006` and `0007`, then deploy. The privacy policy
   changes when accounts are switched on in the app (`server/README.md` there says what it must name).
3. The same secrets in hq; both apps show in Aktivitas.

## Known limits
- hq cannot tell "not connected" from "does not answer" apart: one error code.
- If the secret of an app is removed between an action without an answer and its retry, hq records it as failed.
- The plan limits in `monitor/plan.ts` assume Workers Paid.
- A control reached with Tab can stop behind the dock on a short window.
- CatatSaldo shows a disabled person "Server sedang bermasalah" until its app knows the answer `423`.
- CatatSaldo has readers built on real notifications for GoPay, GoPay Merchant and BTN only; other banks go through a general
  one. Its page shows examples of others.
- The drawings of the product pages still show what the pages correct: how kasbon is taken off, Pairdraw on Intel and how it is
  opened the first time.
- Seen once on the emulator and not again: a crash inside Compose while a story was being deleted. Watch for it in Crashlytics.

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
- [ ] Android in internal testing
- [ ] Anonymous count in CatatSaldo
