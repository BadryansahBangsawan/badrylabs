# badry.labs

Company site of badry.labs, its dashboard ("hq") and the Android app for the owner. Start at `docs/plan.md`: it says what
is done, what is next and who builds it. What to build: `docs/specs/badrylabs.md`. How it looks: `docs/design-system.md` and the
pictures in `design/`. How it moves: `docs/motion.md`. How it is put together: `docs/architecture.md`.

## Who builds what
| Work | Who |
|---|---|
| Everything people see or that moves: site scenes, motion, styling, dashboard screens, Compose UI, widgets | Claude Opus, effort medium, three sessions at most |
| Contract, API, database, jobs, sign-in, integrations, CI, tests of those, Android data layer | Claude Sonnet, effort medium, five sessions at most |
| Mechanical pieces that a script can check, when all five are busy | omp preset SUPER-2 |
| Splitting, briefs, checking, merging, docs, shipping | the lead |

Only Opus edits styling, motion, markup of screens or Compose UI. When other work needs a screen, that session leaves plain
unstyled output and names it in its result.

## Commits
- Every feature, fix series, document set and chore is built in **at least five commits**, each one real step that passes the
  checks. A feature usually goes: contract, failing test, server or logic, screen, states and errors, docs.
- Never pad with empty or cosmetic commits, and never split a step so that a commit is broken. A one-line fix stays one commit.
- Conventional commits, short imperative English subject, body says why. No AI attribution, no tool names.
- One branch per piece (`m1/scene-saldo`), merged with a merge commit so the steps stay visible. No squash.

## Rules of this project
- The look is approved. Match the pictures; propose a change instead of making it.
- Interface text is Indonesian and English, code and docs are English.
- No secret in the repo, logs, briefs or screenshots. Names go in `.dev.vars.example`.
- No invented users, numbers, reviews or clients on the site. Sample data only in tests and local seeds.
- hq never touches another app's database. Changes in CatatKerja and CatatSaldo go through their own repos, rules and release
  order: both are live or close to it, with real people's data.
- A budget in `docs/motion.md` or `docs/architecture.md` that is exceeded is a failing check.

## Never
- Freeze, delete or message real customers of CatatKerja or CatatSaldo while testing. Use test businesses.
- Post, send or publish in the owner's name.
