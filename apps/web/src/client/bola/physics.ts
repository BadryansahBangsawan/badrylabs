/** A thrown ball: gravity, the edges of the window and the things a scene puts in its way. */
import type { Point } from './path'
import { STEP } from './spring'

export interface Body extends Point {
  vx: number
  vy: number
  r: number
}

/** A straight bar with round ends, or a box. */
export type Solid =
  | {
      jenis: 'batang'
      a: Point
      b: Point
      tebal: number
      /** Also stops a ball in the hand: it slides along instead of passing through. */
      padat?: boolean
      kena?: (speed: number) => void
    }
  | { jenis: 'kotak'; x: number; y: number; w: number; h: number; kena?: (speed: number) => void }

export interface World {
  width: number
  height: number
  solids: Solid[]
}

export interface Hit {
  speed: number
  /** Direction the ball is pushed back in. */
  normal: Point
}

export const GRAVITY = 3000
export const TOP_SPEED = 4200
/** Share of the speed a bounce keeps, straight on and along the surface. */
const BOUNCE = 0.56
const GRIP = 0.985

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

/** The point of a solid closest to the ball, and how far the ball must stay from it. */
function nearest(solid: Solid, ball: Point): Point & { keep: number } {
  if (solid.jenis === 'kotak') {
    return {
      x: clamp(ball.x, solid.x, solid.x + solid.w),
      y: clamp(ball.y, solid.y, solid.y + solid.h),
      keep: 0,
    }
  }
  const { a, b } = solid
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = clamp(((ball.x - a.x) * dx + (ball.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return { x: a.x + dx * t, y: a.y + dy * t, keep: solid.tebal / 2 }
}

function rebound(body: Body, nx: number, ny: number): number {
  const into = -(body.vx * nx + body.vy * ny)
  if (into <= 0) return 0
  // Slow contacts do not bounce: the ball lies on the surface and rolls.
  const back = into < 90 ? 0 : BOUNCE
  const tx = (body.vx + into * nx) * GRIP
  const ty = (body.vy + into * ny) * GRIP
  body.vx = tx + into * back * nx
  body.vy = ty + into * back * ny
  return into
}

/** Pushes the ball out of a solid and returns the way it was pushed, if they touched. */
function part(solid: Solid, body: Body): Point | undefined {
  const near = nearest(solid, body)
  const dx = body.x - near.x
  const dy = body.y - near.y
  const away = Math.hypot(dx, dy)
  const keep = near.keep + body.r
  if (away >= keep) return undefined
  // Its centre is inside: up is the way out that looks right.
  const normal = away > 0 ? { x: dx / away, y: dy / away } : { x: 0, y: -1 }
  body.x = near.x + normal.x * keep
  body.y = near.y + normal.y * keep
  return normal
}

/** Keeps a held ball outside the solids that stop a hand. */
export function hold(body: Body, solids: Solid[]) {
  for (const solid of solids) {
    if (solid.jenis !== 'batang' || !solid.padat) continue
    const normal = part(solid, body)
    if (!normal) continue
    const into = body.vx * normal.x + body.vy * normal.y
    if (into >= 0) continue
    body.vx -= into * normal.x
    body.vy -= into * normal.y
  }
}

/** Moves the ball for `dt` seconds and returns the hardest hit on the way. */
export function fly(body: Body, world: World, dt: number): Hit | undefined {
  let hardest: Hit | undefined
  const hit = (nx: number, ny: number) => {
    const speed = rebound(body, nx, ny)
    if (speed > (hardest?.speed ?? 0)) hardest = { speed, normal: { x: nx, y: ny } }
    return speed
  }

  for (let left = dt; left > 1e-6; left -= STEP) {
    const h = Math.min(left, STEP)
    body.vy += GRAVITY * h
    const speed = Math.hypot(body.vx, body.vy)
    if (speed > TOP_SPEED) {
      body.vx *= TOP_SPEED / speed
      body.vy *= TOP_SPEED / speed
    }
    body.x += body.vx * h
    body.y += body.vy * h

    for (const solid of world.solids) {
      const normal = part(solid, body)
      if (!normal) continue
      const force = hit(normal.x, normal.y)
      if (force > 0) solid.kena?.(force)
    }

    const { r } = body
    if (body.x < r) {
      body.x = r
      hit(1, 0)
    } else if (body.x > world.width - r) {
      body.x = world.width - r
      hit(-1, 0)
    }
    if (body.y < r) {
      body.y = r
      hit(0, 1)
    } else if (body.y > world.height - r) {
      body.y = world.height - r
      hit(0, -1)
    }
  }
  return hardest
}
