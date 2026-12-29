/** The maths of the journey: where the page is, and where the ball belongs. No DOM in here. */

export interface Point {
  x: number
  y: number
}

/** How the ball gets to a station from the one before it. */
export type Way =
  /** in a straight line, on a surface */
  | 'gelinding'
  /** off an edge, falling faster and faster */
  | 'jatuh'
  /** up and over in an arc */
  | 'lompat'
  /** in one hop that goes along with the page, so that it stays in the window from scene to scene */
  | 'ikut'
  /** along a curve in the coordinates of the stage, from 0 to 1, starting where the ball is */
  | ((t: number, dari: Point) => Point)

export interface Stasiun extends Point {
  /** Radius of the ball here. */
  r: number
  /**
   * When the ball is here, in screens of scrolling: -1 the scene's top enters at the bottom of the
   * window, 0 it fills the window, `stage.tahan` it lets go again.
   */
  pada: number
  /** The way here; a straight line if left out. */
  lewat?: Way
  /** How the scroll is spread over the way here, 0 to 1 onto 0 to 1; even if left out. */
  laju?: (t: number) => number
  /** The ball hits something here: the direction it is pushed back in. */
  benturan?: Point
  /** The ball cannot roll on past this point by its own speed, it bounces back. */
  dinding?: boolean
  /** This is where the scene shows the ball at rest. One per scene. */
  istirahat?: boolean
  /**
   * The ball makes the way here in its own time, as a real leap or fall, once the scroll reaches
   * this station; it never hangs in the air. It leaves earlier when its last place would scroll out
   * of the window. With `lewat: 'jatuh'` it drops off, else it leaps.
   */
  sendiri?: boolean
  /** A fast scroll must not skip this station. */
  singgah?: boolean
  /** The ball sets off for this station by itself, and it touches down with this speed. */
  tuju?: () => void
  tiba?: (kecepatan: number) => void
}

/** A scene as the page measures it. */
export interface Stage {
  /** Scroll position at which the stage fills the window. */
  start: number
  width: number
  height: number
  /** How long the stage holds, in pixels of scrolling. */
  hold: number
}

export interface Knot extends Stasiun {
  scene: number
  /** Scroll position that belongs to this station. */
  scroll: number
}

/**
 * How far the picture has moved up at a scroll position. While a stage holds, it does not move, so
 * all stages together form one still sheet, and the path of the ball is one line on it.
 */
export function camera(stages: Stage[], scroll: number): number {
  let moved = scroll
  for (const { start, hold } of stages) moved -= Math.min(Math.max(scroll - start, 0), hold)
  return moved
}

const SAMPLES = 40

interface Leg {
  from: Knot
  to: Knot
  /** Distance and turn since the start of the journey, at each sample. */
  points: Point[]
  length: number[]
  turn: number[]
}

export interface Path {
  knots: Knot[]
  legs: Leg[]
  length: number
}

export interface Place extends Point {
  r: number
  /** Turn of a ball that rolled here, in radians. */
  turn: number
  /** The leg it is on, and how far along, 0 to 1. */
  leg: number
  along: number
}

function trace(from: Knot, to: Knot): (t: number) => Point {
  const { lewat = 'gelinding' } = to
  if (typeof lewat === 'function') return (t) => lewat(t, from)
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (lewat === 'jatuh') return (t) => ({ x: from.x + dx * t, y: from.y + dy * t * t })
  if (lewat === 'lompat') {
    // The top of the arc clears the higher end by two balls; gravity does the rest.
    const top = Math.min(0, dy) - 2 * Math.max(from.r, to.r)
    const up = Math.sqrt(-top)
    const total = up + Math.sqrt(dy - top)
    return (t) => ({ x: from.x + dx * t, y: from.y + top + (t * total - up) ** 2 })
  }
  // Between two scenes the page moves as evenly as this line, so in the window only the hop is left.
  const hop = lewat === 'ikut' ? 8 * Math.max(from.r, to.r) : 0
  return (t) => ({ x: from.x + dx * t, y: from.y + dy * t - hop * t * (1 - t) })
}

/**
 * How high above its goal and its start a leap goes, and how long it takes with real gravity,
 * within what the eye still follows.
 */
export function leapOf(dy: number, r: number, falls: boolean): { up: number; time: number } {
  const up = falls && dy > 0 ? 0 : Math.max(0, -dy) + 1.3 * r
  const time = (Math.sqrt(up) + Math.sqrt(up + dy)) / Math.sqrt(1500)
  return { up, time: Math.min(Math.max(time, 0.26), falls ? 0.5 : 0.6) }
}

/** Height of a leap at `t` from 0 to 1, from 0 to `dy`. */
export function leapAt(up: number, dy: number, t: number): number {
  const rise = Math.sqrt(up)
  const total = rise + Math.sqrt(Math.max(up + dy, 0))
  return (t * total - rise) ** 2 - up
}

/** A leg the ball flies by itself, as the two ends of it. */
export interface Flight {
  a: number
  b: number
  from: Knot
  to: Knot
}

export const flights = (path: Path): Flight[] =>
  path.legs
    .filter(({ to }) => to.sendiri)
    .map(({ from, to, length }) => ({
      a: length[0] as number,
      b: length[SAMPLES] as number,
      from,
      to,
    }))

/** Joins the stations of all scenes, already on the shared sheet, into one path. */
export function join(knots: Knot[]): Path {
  const legs: Leg[] = []
  let length = 0
  let turn = 0
  for (let i = 1; i < knots.length; i++) {
    const from = knots[i - 1] as Knot
    const to = knots[i] as Knot
    const at = trace(from, to)
    const leg: Leg = { from, to, points: [at(0)], length: [length], turn: [turn] }
    for (let n = 1; n <= SAMPLES; n++) {
      const a = leg.points[n - 1] as Point
      const b = at(n / SAMPLES)
      const step = Math.hypot(b.x - a.x, b.y - a.y)
      length += step
      turn += (Math.sign(b.x - a.x) * step) / (from.r + ((to.r - from.r) * n) / SAMPLES)
      leg.points.push(b)
      leg.length.push(length)
      leg.turn.push(turn)
    }
    legs.push(leg)
  }
  return { knots, legs, length }
}

const mix = (list: number[], position: number) => {
  const i = Math.min(Math.floor(position), list.length - 2)
  const a = list[i] as number
  return a + ((list[i + 1] as number) - a) * (position - i)
}

/** Distance along the path that belongs to a scroll position. */
export function distanceAt(path: Path, scroll: number): number {
  for (const { from, to, length } of path.legs) {
    if (scroll >= to.scroll) continue
    if (scroll <= from.scroll) return length[0] as number
    if (to.sendiri) return length[0] as number
    const t = (scroll - from.scroll) / (to.scroll - from.scroll)
    return mix(length, (to.laju ?? ((even: number) => even))(t) * SAMPLES)
  }
  return path.length
}

/** Distance along the path of a station. */
export function distanceOf(path: Path, knot: Knot): number {
  const leg = path.legs[path.knots.indexOf(knot)]
  return leg ? (leg.length[0] as number) : path.length
}

/** Where the ball is after a distance. Past either end it goes straight on. */
export function placeAt(path: Path, distance: number): Place {
  let index = path.legs.findIndex(({ length }) => distance < (length[SAMPLES] as number))
  if (index < 0) index = path.legs.length - 1
  const leg = path.legs[index] as Leg
  const { points, length, turn, from, to } = leg

  let low = 0
  let high = SAMPLES
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if ((length[middle] as number) <= distance) low = middle
    else high = middle
  }
  const a = points[low] as Point
  const b = points[high] as Point
  const start = length[low] as number
  const step = (length[high] as number) - start
  const f = step > 0 ? (distance - start) / step : 0
  const along = Math.min(Math.max((low + f) / SAMPLES, 0), 1)
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    r: from.r + (to.r - from.r) * along,
    turn: (turn[low] as number) + ((turn[high] as number) - (turn[low] as number)) * f,
    leg: index,
    along,
  }
}
