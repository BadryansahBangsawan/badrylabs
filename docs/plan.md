# Build plan

**Now:** wave 0 is being closed while wave 1 runs on top of it. Tick a box here only after the lead has checked it.

Sessions run headless in the background, one git worktree each (`.worktrees/<name>`), one milestone part per brief, a fresh
session per brief. Ready briefs are in `.briefs/` (not in git). Limits: 4 Claude Opus and 5 Claude Sonnet sessions, all at
effort medium. The Mac has 16 GB: look at `memory_pressure` before each start and hold the next session back while memory is
short, or tests time out for no reason of their own.

## Waves
| Wave | Session | Piece | Needs |
|---|---|---|---|
| 0 | Sonnet a | `00a-apps`: workspace, both Workers, health, CI, deploy, budgets | |
| 0 | Sonnet b | `00b-packages`: contract, samples, D1 schema, tokens and fonts | |
| 1 | Opus A | `10-ball`: tokens and fonts, `Bola` engine, scenes 0 to 2, top bar | 0 |
| 1 | Opus B | `20-hq-shell`: dashboard shell, dock, switcher, line chart with the ball, `aktivitas`, `satu-app`, all states, on sample data from the contract | 0 |
| 1 | Opus C | `12-entry-screens`: sign-in, code, form, sent, 404, all states, without the ball's motion | 0 |
| 1 | Opus D | `13-static-scenes`: scenes 3 to 10 as still markup, no motion | 0 |
| 1 | Sonnet a | `11-site-api`: snapshot, publish and revert, stories, visits, GitHub changes, SEO routes | 0 |
| 1 | Sonnet b | `21a-auth`: sign-in with TOTP, sessions, bearer tokens, route guard, logs | 0 |
| 1 | Sonnet c | `21b-monitor`: health checks, events, alerts, Telegram outbox, overview, backup | 0 |
| 1 | Sonnet d | `22a-ops-catatkerja`: `/api/ops/v1` in the CatatKerja repo | 0 |
| 1 | Sonnet e | `22b-ops-catatsaldo`: `/api/ops/v1` in the CatatSaldo repo | 0 |
| 2 | Opus A | motion of scenes 3 to 6 | 10, 13 |
| 2 | Opus C | motion of scenes 7 to 10; the ball in form, sent and 404 | 10, 12, 13 |
| 2 | Opus B | alerts, history, settings, `situs`, inbox | 20 |
| 2 | Sonnet | Android data layer: Ktor client from the OpenAPI file, Room, token, push, WorkManager | 21a |
| 3 | Opus A, C | product pages, English, sound, reduced motion, budgets | scenes |
| 3 | Opus B | Android: theme, navigation, all screens, widgets, notifications | Android data |
| 3 | Sonnet | bbserver check, restore test, Android release build and Play track | 21b |
| 4 | both | milestone 4, then 5, then 6, same split | 3 |

Before wave 3 the lead draws four product pages (CatatKerja, CatatBerkas, Pairdraw, Awet) and gets the owner's yes.

The site goes live at the end of wave 3 part A, without waiting for Android.

## Start commands
```sh
P="/Volumes/Badry's SSD/Badry's file/code/Aplikasi & Tools/badrylabs"
git -C "$P" worktree add "$P/.worktrees/<name>" -b "<branch>"
# omp
cd "$P/.worktrees/<name>" && omp -p --preset SUPER-2 "$(cat "$P/.briefs/<brief>.md")" > "$P/.briefs/<brief>.log" 2>&1 < /dev/null
# Claude: --model opus or --model sonnet
cd "$P/.worktrees/<name>" && claude -p "$(cat "$P/.briefs/<brief>.md")" --model opus --effort medium \
  --dangerously-skip-permissions > "$P/.briefs/<brief>.log" 2>&1 < /dev/null
```
Checked on 2026-12-29: SUPER-2 answers with its new key. SUPER-1 does not (its plan has ended): do not use it.

## Gate between waves
1. Every checklist item of the brief has evidence in its result file, and the lead repeated the checks.
2. Screens: the lead looked at pictures and at a recording next to the drawing, phone and laptop.
3. Lint, types, tests and budgets pass on the merged branch.
4. Boxes in `docs/specs/badrylabs.md` ticked, proof written in its completeness table.

## Done
- [x] Design of site, dashboard, form, 404, widgets and notifications: 0 accessibility errors on all pages (2026-12-29)
- [x] Spec, architecture, motion, design system, decisions
- [ ] Wave 0
- [ ] Wave 1
- [ ] Wave 2
- [ ] Wave 3, site live
- [ ] Wave 3, Android in internal testing
- [ ] Wave 4
