# Build plan

**Now (2026-12-30):** site, dashboard, Android app and the operations APIs of CatatKerja and CatatSaldo are built and tested
locally on `m1/integration`. Nothing is deployed, no remote resource exists. **Next:** the owner's yes on the product pages,
then the first deploy. What each open box still needs is in `docs/specs/badrylabs.md`.

## Open pieces
| Piece | Who | Needs |
|---|---|---|
| Five product pages with their page transitions; pictures in `design/situs/halaman/` | Opus | the owner's yes on the pictures |
| New pictures of the scenes in hq and Android (`situs/*.webp`): four still show the old CatatBerkas tile in their top bar | with the product pages | |
| First deploy | lead | the list below |
| Speed on the owner's phone: site, Android cold start, scrolling | lead | the phone connected, the owner's yes to install |
| Android job in `check.yml`: `./gradlew test lint` when `apps/android` or `packages/contract` changes | Sonnet | GitHub Actions running |
| `ops/heartbeat` on bbserver | lead | hq live, Telegram bot |
| Anonymous count in CatatSaldo (milestone 6) | Sonnet | after the first deploy |

## Waiting for the owner
1. The eight pictures in `design/situs/halaman/`: yes, or what to change.
2. GitHub: Actions does not run on the private repository (billing). Agreed: public for the release, private afterwards. Before
   that the owner decides whether the client names in the old commits are rewritten.
3. The GitHub secret `CLOUDFLARE_API_TOKEN`.
4. Turnstile widget, Telegram bot, GitHub token, Cloudflare analytics token. Later: Firebase project, Play app and upload key,
   Play service account.
5. A yes to release CatatKerja and CatatSaldo with their operations API: both hold real people's data.
6. `badrylabs.com`. Until then `workers.dev`.
7. Listening to the six sounds, reading the privacy page.

## First deploy, in this order
1. CatatKerja (`feat/ops-actions`): secret `OPS_API_SECRET`, migrations `0040` and `0041` **before** the merge to `main`,
   because its CI deploys on `main`.
2. CatatSaldo (`feat/ops-actions`): secret `OPS_SECRET`, migrations `0006` and `0007`, then deploy. The privacy policy
   changes when accounts are switched on in the app (`server/README.md` there says what it must name).
3. Resources, in `packages/db`. The ids replace the placeholders in `packages/db/src/database.ts` and both
   `cloudflare.config.ts`; `scripts/database.test.ts` checks that they agree.
   ```sh
   bunx cf d1 create --name badrylabs --primary-location-hint apac --read-replication-mode auto
   bunx cf kv namespaces create --title badrylabs-site
   bunx cf r2 buckets create --name badrylabs-backup --location-hint apac
   bunx cf queues create --queue-name badrylabs-alerts
   ```
4. GitHub: secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, variable `TURNSTILE_SITE_KEY`.
5. Pull request, all checks green, merge. The workflow migrates, deploys hq, then web.
6. Secrets of hq (`apps/hq/.dev.vars.example`), then `owner:create --remote`.
7. Publish the site once from hq, so the snapshot exists.
8. Prove it live: `/health` on both, a story, an alert, sign-in, both apps in Aktivitas, the first backup restored into an
   empty database, a rollback and back. Write it in the completeness table.
9. Domain, then HSTS. Repository private again.

## Known limits
- hq cannot tell "not connected" from "does not answer" apart: one error code.
- If the secret of an app is removed between an action without an answer and its retry, hq records it as failed.
- The plan limits in `monitor/plan.ts` assume Workers Paid.
- A control reached with Tab can stop behind the dock on a short window.
- CatatSaldo shows a disabled person "Server sedang bermasalah" until its app knows the answer `423`.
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
- [ ] Product pages
- [ ] Site and hq live
- [ ] Android in internal testing
- [ ] Anonymous count in CatatSaldo
