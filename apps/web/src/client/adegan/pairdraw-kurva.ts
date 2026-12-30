/** The curve of scene 5 as numbers, in the 624 units it is drawn in. No movement in here. */
import type { Point } from '../bola/scene'

/** Where the ball ends, and how far before it the curve stops under it. */
export const UJUNG: Point = { x: 492, y: 120 }
const START: Point = { x: 108, y: 408 }
const UNDER = 96
/** Length of both handles: a quarter circle at rest. */
const HANDLE = 159.1

export interface Kurva {
  a: Point
  /** The two handles. */
  p: Point
  q: Point
  b: Point
}

/** The curve to a ball: it leaves the square upwards and reaches the ball from the left. */
export function kurva(ball: Point): Kurva {
  const b = { x: ball.x - UNDER, y: ball.y }
  // A ball that comes close needs shorter handles, or the curve would tie a knot.
  const far = Math.hypot(b.x - START.x, b.y - START.y) / 407.3
  const handle = HANDLE * Math.min(Math.max(far, 0.35), 1.5)
  return {
    a: START,
    p: { x: START.x, y: START.y - handle },
    q: { x: b.x - handle, y: b.y },
    b,
  }
}

const n = (value: number) => value.toFixed(1)

export const garisKurva = ({ a, p, q, b }: Kurva) =>
  `M${n(a.x)} ${n(a.y)}C${n(p.x)} ${n(p.y)} ${n(q.x)} ${n(q.y)} ${n(b.x)} ${n(b.y)}`

export function titikKurva({ a, p, q, b }: Kurva, t: number): Point {
  const s = 1 - t
  const at = (u: 'x' | 'y') =>
    s ** 3 * a[u] + 3 * s * s * t * p[u] + 3 * s * t * t * q[u] + t ** 3 * b[u]
  return { x: at('x'), y: at('y') }
}
