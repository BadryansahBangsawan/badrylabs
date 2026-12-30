/** The surface of the water of scene 6: a row of columns that pull at each other, as numbers. */
import type { Moving } from '../bola/spring'

/** A still surface as it is drawn, 1440 wide: three corners and the handles between them. */
export type Diam = [number, number][]

const DRAWN: Diam = [
  [0, 14],
  [240, -8],
  [420, 34],
  [720, 14],
  [1020, -6],
  [1200, 34],
  [1440, 14],
]
const COLUMNS = 24
const WIDE = 1440 / COLUMNS
/** Back to level, and the friction that ends it. */
const LEVEL = 46
const FRICTION = 3.6
/** What a column passes on to the next: a wave crosses half the picture in 0.6 s. */
const TENSION = 420
/** Never higher than this, in units of the drawing. */
const MOST = 30
const STEP = 1 / 120

function drawnAt(drawn: Diam, x: number): number {
  const from = x < (drawn[3]?.[0] ?? 720) ? 0 : 3
  const part = drawn.slice(from, from + 4)
  const at = (t: number, i: 0 | 1) => {
    const [a, b, c, d] = part.map((point) => point[i]) as [number, number, number, number]
    const s = 1 - t
    return s ** 3 * a + 3 * s * s * t * b + 3 * s * t * t * c + t ** 3 * d
  }
  let low = 0
  let high = 1
  while (high - low > 1e-4) {
    const middle = (low + high) / 2
    if (at(middle, 0) < x) low = middle
    else high = middle
  }
  return at(low, 1)
}

const heights = (drawn: Diam) =>
  Array.from({ length: COLUMNS + 1 }, (_, i) => drawnAt(drawn, i * WIDE))

/** A smooth line through the columns. */
function line(heights: number[], wide: number, unit: number): string {
  const n = (value: number) => value.toFixed(1)
  const y = (i: number) => (heights[Math.min(Math.max(i, 0), COLUMNS)] as number) * unit
  let text = `M0 ${n(y(0))}`
  for (let i = 0; i < COLUMNS; i++) {
    const bend = (at: number) => (y(at + 1) - y(at - 1)) / 6
    text += `C${n((i + 1 / 3) * wide)} ${n(y(i) + bend(i))} ${n((i + 2 / 3) * wide)} ${n(y(i + 1) - bend(i + 1))} ${n((i + 1) * wide)} ${n(y(i + 1))}`
  }
  return text
}

export class Permukaan {
  private readonly rest: number[]
  private readonly columns: Moving[]
  private left = 0

  constructor(drawn: Diam = DRAWN) {
    this.rest = heights(drawn)
    this.columns = this.rest.map(() => ({ value: 0, speed: 0 }))
  }

  /** Something moves the water at `x` (0 to 1 across) with `speed` units a second, down is more. */
  tarik(x: number, speed: number, dt: number) {
    this.columns.forEach((column, i) => {
      const far = x * COLUMNS - i
      column.speed += speed * 7 * dt * Math.exp(-far * far * 0.22)
    })
  }

  /** True while it still moves. */
  langkah(dt: number): boolean {
    const { columns } = this
    this.left += dt
    for (; this.left >= STEP; this.left -= STEP) {
      const before = columns.map(({ value }) => value)
      columns.forEach((column, i) => {
        const here = before[i] as number
        const sides = (before[i - 1] ?? here) + (before[i + 1] ?? here) - 2 * here
        column.speed += (sides * TENSION - here * LEVEL - column.speed * FRICTION) * STEP
        column.value = Math.min(Math.max(here + column.speed * STEP, -MOST), MOST)
      })
    }
    if (columns.some(({ value, speed }) => Math.abs(value) > 0.25 || Math.abs(speed) > 2))
      return true
    for (const column of columns) Object.assign(column, { value: 0, speed: 0 })
    return false
  }

  /** The water itself, in the units of its drawing. */
  ombak(): string {
    return `${line(
      this.columns.map(({ value }, i) => value + (this.rest[i] as number)),
      WIDE,
      1,
    )}V54H0Z`
  }

  /** The straight edge under which the digits turn dark, in pixels. */
  tepi(flat: number, width: number, unit: number, bottom: number): string {
    const heights = this.columns.map(({ value }) => value + flat)
    return `path("${line(heights, width / COLUMNS, unit)}V${bottom.toFixed(0)}H0Z")`
  }
}
