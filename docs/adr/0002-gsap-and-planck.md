# 0002. GSAP for the journey, Planck for the jar

**Status:** accepted, 2026-12-29

One element travels through eleven scenes, along paths, scrubbed by scroll and interrupted by hand.

| Option | gzip | Why or why not |
|---|---|---|
| CSS scroll-driven animations | 0 | runs without a library, but cannot hand over to a grab, a throw or a spring |
| `motion` 15.0.3 | 72 KB whole, less when tree-shaken | strong for UI, weaker for long scrubbed paths and SVG |
| **GSAP 3.15.1** | 28 KB core, 18 ScrollTrigger, 10 MotionPath, 12 for the small plugins | timelines, paths, letters, inertia in one tool; free for sites that charge their visitors nothing |
| matter-js 0.20 | 26 KB | last release June 2024 |
| **Planck 1.5.1** | 55 KB | maintained (October 2026), stable stacks of circles; loaded only near the jar |
| Rapier | WASM, larger | not needed for 70 circles |

**Consequences:** never put GSAP on a page that visitors pay for without checking its licence again. Small state changes
(buttons, dialogs, the dashboard) stay plain CSS and view transitions.
