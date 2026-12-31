# badry.labs

The company site, the dashboard behind it and the Android app that watches CatatKerja, CatatSaldo, CatatBerkas, Pairdraw and
Awet.

| Folder | Holds |
|---|---|
| `apps/web` | public site |
| `apps/hq` | dashboard, API and jobs |
| `apps/android` | dashboard as an Android app |
| `packages/contract` | Zod schemas, `openapi.json`, samples |
| `packages/db` | schema, migrations, restore |
| `packages/ui` | tokens, fonts, version watcher, error reports |
| `ops/heartbeat` | check that runs outside Cloudflare and reports when hq is silent |
| `design` | drawings: `situs.fig`, `dasbor.fig`, pictures of every screen |
| `docs` | plan, spec, architecture, motion, design system, decisions |

Status: site and dashboard are live, the Android app is not released. What is open is in `docs/plan.md`.

## Start
Needs Bun and Node 24.

```sh
bun install
cp apps/hq/.dev.vars.example apps/hq/.dev.vars   # fill in BETTER_AUTH_SECRET, any long random text
bun dev                                          # migrates the local database; web on 3000, hq on 3001
bun run --cwd apps/hq owner:create --local       # the one account of hq
```
`HQ_SAMPLES=1 bun dev` shows hq with sample data. The contact form works locally with Cloudflare's test keys.

## Check
| Command | Does |
|---|---|
| `bun run check` | lint, types and tests, side by side |
| `bun run build && bun run size` | build and size budgets of the site |
| `bun run --cwd apps/web e2e` | browser tests of the site, on sample data |
| `bun run --cwd apps/hq e2e` | browser tests of hq, on sample data and against its server |
| `bun run e2e:ops --catatkerja <repo> --catatsaldo <repo>` | hq with the real servers of both apps, on local databases; also restore and heartbeat |

`E2E_PORT` moves the browser tests to another port, so several checkouts can run at once. One test of the site loads the real
Turnstile widget and needs the network.

## Database
```sh
bun run --cwd packages/db db:generate        # a migration from a change in src/schema.ts
bun run --cwd packages/contract openapi:write # after a change in the contract
```
Restoring a backup: `docs/architecture.md`, "Backup and restore".

## Android
Needs JDK 21 and the SDK platform 37.2. In `apps/android`:

```sh
./gradlew test lint assembleDebug
adb reverse tcp:5220 tcp:<port of hq>        # the debug app talks to localhost:5220
```
- Screen tests: install the debug app and its test app, then
  `adb shell am instrument -w com.badrylabs.hq.dev.test/com.badrylabs.hq.HqRunner`; pictures with `-e gallery <folder>`.
- Address of the server: `-Phq.url=` for a release, `-Phq.debugUrl=` for debug.
- Release: raise `hq.versionCode` and `hq.versionName` in `gradle.properties`, add one to three lines to `release-notes.json`,
  merge, then run `bun run release:android` on a clean `main` with `ANDROID_HOME` and `JAVA_HOME` set. It builds, signs, checks
  and uploads; phones offer the version at the next start. `--check` stops before the upload. It needs the key
  (`docs/architecture.md`, "Secrets") and a signed-in wrangler.
- Before every release build with `--check`, install that file on an emulator, open it and sign in: a version that cannot start cannot
  bring the next one either, and only a cable helps then.
- A bad release: revert the change, raise the version again and release. Android does not install an older version.
- First install: `adb install apps/android/app/build/outputs/apk/release/app-release.apk`.
- Push needs `app/google-services.json` (git-ignored). Without it the app runs without push.

## Deploy
A merge to `main` runs the checks, applies the migrations, then deploys hq and web (`.github/workflows/deploy.yml`). It needs
the GitHub secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` and the variable `TURNSTILE_SITE_KEY`; with
Cloudflare's test key it stops before anything changes. First deploy: `docs/plan.md`.

A release stops when a Worker was changed outside this repository. Look at that change first; to replace it, run the workflow by
hand with `gh workflow run deploy.yml -f force=true`. The secrets of the Workers stay.

**Roll back:** put the version before the last one back on 100%, for each Worker on its own (`badrylabs-web`, `badrylabs-hq`): in the
Cloudflare dashboard under Workers, Deployments, or with
`POST /accounts/<account>/workers/scripts/<worker>/deployments` and the body
`{"strategy":"percentage","versions":[{"version_id":"<id>","percentage":100}]}`; `GET` on the same address lists the ids. Both
versions answer for about half a minute; `/health` shows the commit. The database stays as it is, so a migration must work with
the version before it. After a rollback through the API the next release can stop as above.

Lost the phone or the password: `BETTER_AUTH_SECRET=<the secret of production> bun run --cwd apps/hq owner:create --remote
--reset`. It asks for the email first.
