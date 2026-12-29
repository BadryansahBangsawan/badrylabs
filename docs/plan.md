# Build plan

**Now:** design approved, nothing built. **Next:** wave 0. Tick a box here only after the lead has checked it.

Sessions run headless in the background, one git worktree each (`.worktrees/<name>`), one milestone part per brief, a fresh
session per brief. Ready briefs are in `.briefs/` (not in git). Limits: 2 Claude Opus sessions at effort medium, SUPER-2 as
listed.

## Waves
| Wave | Session | Piece | Needs |
|---|---|---|---|
| 0 | SUPER-2 | `00-foundation`: workspace, both Workers, D1, contract, CI, deploy, health | |
| 1 | Opus A | `10-ball`: tokens and fonts, `Bola` engine, scenes 0 to 2, top bar | 0 |
| 1 | Opus B | `20-hq-shell`: dashboard shell, dock, switcher, line chart with the ball, `aktivitas`, `satu-app`, all states, on sample data from the contract | 0 |
| 1 | SUPER-2 a | `11-site-api`: snapshot, publish and revert, stories, visits, GitHub changes, SEO routes | 0 |
| 1 | SUPER-2 b | `21-auth-monitor`: sign-in with TOTP, health checks, events, alerts, Telegram outbox, backup | 0 |
| 1 | SUPER-2 c | `22-ops-api`: `/api/ops/v1` in CatatKerja and CatatSaldo, each in its own repo and branch | 0 |
| 2 | Opus A | scenes 3 to 6, then 7 to 10 | 10 |
| 2 | Opus B | sign-in, alerts, history, settings, `situs`, inbox | 20 |
| 2 | SUPER-2 | Android data layer: Ktor client from the OpenAPI file, Room, token, push, WorkManager | 21 |
| 3 | Opus A | form, sent, 404, product pages, English, sound, reduced motion, budgets | scenes |
| 3 | Opus B | Android: theme, navigation, all screens, widgets, notifications | Android data |
| 3 | SUPER-2 | bbserver check, restore test, Android release build and Play track | 21 |
| 4 | both | milestone 4, then 5, then 6, same split | 3 |

Before wave 3 the lead draws four product pages (CatatKerja, CatatBerkas, Pairdraw, Awet) and gets the owner's yes.

The site goes live at the end of wave 3 part A, without waiting for Android.

## Start commands
```sh
P="/Volumes/Badry's SSD/Badry's file/code/Aplikasi & Tools/badrylabs"
git -C "$P" worktree add "$P/.worktrees/<name>" -b "<branch>"
# omp
cd "$P/.worktrees/<name>" && omp -p --preset SUPER-2 "$(cat "$P/.briefs/<brief>.md")" > "$P/.briefs/<brief>.log" 2>&1 < /dev/null
# Opus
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
