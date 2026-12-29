/** The shape of the ball: longer in the direction it flies, flat for a moment where it lands. */
import type { Point } from './path'
import { LAND, type Moving, pull } from './spring'

/** docs/motion.md: never more than 12%. */
export const MOST = 0.12

export interface Shape {
  /** Flattening after a hit, and the direction it was pushed back in. */
  flat: Moving
  normal: Point
}

export const round = (): Shape => ({ flat: { value: 0, speed: 0 }, normal: { x: 0, y: -1 } })

export function press(shape: Shape, speed: number, normal: Point) {
  if (speed < 120) return
  shape.normal = normal
  shape.flat.speed = Math.max(shape.flat.speed, Math.min(speed / 700, 3.4))
}

export const relax = (shape: Shape, dt: number) => pull(shape.flat, 0, LAND, dt)

/**
 * The CSS matrix for the shape. The area stays the same, and the ball moves into the surface by
 * what it lost in height, so it never lifts off.
 */
export function matrix(shape: Shape, vx: number, vy: number, r: number): string {
  const speed = Math.hypot(vx, vy)
  const stretch = Math.min(speed / 26000, MOST / 2)
  const { x, y } = shape.normal
  const flat = Math.min(Math.max(shape.flat.value, -MOST), MOST)

  let p = -flat * (x * x - y * y)
  let q = -flat * 2 * x * y
  if (speed > 1) {
    p += (stretch * (vx * vx - vy * vy)) / (speed * speed)
    q += (stretch * 2 * vx * vy) / (speed * speed)
  }
  const size = Math.hypot(p, q)
  if (size > MOST) {
    p *= MOST / size
    q *= MOST / size
  }
  const sink = Math.max(flat, 0) * r
  const f = (value: number) => value.toFixed(4)
  return `matrix(${f(1 + p)},${f(q)},${f(q)},${f(1 - p)},${f(-x * sink)},${f(-y * sink)})`
}
