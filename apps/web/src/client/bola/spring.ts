export interface Spring {
  stiffness: number
  damping: number
}

/** The springs of docs/motion.md. */
export const FOLLOW: Spring = { stiffness: 210, damping: 26 }
export const LAND: Spring = { stiffness: 420, damping: 20 }
export const SETTLE: Spring = { stiffness: 170, damping: 17 }

export interface Moving {
  value: number
  speed: number
}

/** The longest step the maths stays stable and equal at every frame rate for. */
export const STEP = 1 / 240

/** Moves `thing` towards `target` for `dt` seconds. */
export function pull(thing: Moving, target: number, spring: Spring, dt: number) {
  for (let left = dt; left > 1e-6; left -= STEP) {
    const h = Math.min(left, STEP)
    thing.speed += ((target - thing.value) * spring.stiffness - thing.speed * spring.damping) * h
    thing.value += thing.speed * h
  }
}

export const isStill = (thing: Moving, target: number, near: number) =>
  Math.abs(target - thing.value) < near && Math.abs(thing.speed) < near * 10
