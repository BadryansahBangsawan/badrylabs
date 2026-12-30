import type { AppSlug, DayValue, Overview, OverviewEvent } from '@badrylabs/contract'
import { formatDay, wibDay } from './format'

/** Position of a day on the line: both 0 to 1, `y` counted from the top. */
export interface Point {
  x: number
  y: number
}

export function pointsOf(line: DayValue[]): Point[] {
  const max = Math.max(1, ...line.map((day) => day.value))
  const last = Math.max(1, line.length - 1)
  return line.map((day, i) => ({ x: line.length === 1 ? 1 : i / last, y: 1 - day.value / max }))
}

/** A curve that is level at every day, on a 100 by 100 field, so no peak is higher than its value. */
export function curve(points: Point[]): string {
  const at = (value: number) => +(value * 100).toFixed(2)
  return points
    .map((point, i) => {
      const before = points[i - 1]
      if (!before) return `M${at(point.x)} ${at(point.y)}`
      const middle = at((before.x + point.x) / 2)
      return `C${middle} ${at(before.y)} ${middle} ${at(point.y)} ${at(point.x)} ${at(point.y)}`
    })
    .join('')
}

/** Where a key of the keyboard goes from a day; `undefined` for a key that means nothing here. */
export function dayAfterKey(key: string, day: number, today: number): number | undefined {
  const next = {
    ArrowLeft: day - 1,
    ArrowDown: day - 1,
    ArrowRight: day + 1,
    ArrowUp: day + 1,
    PageDown: day - 7,
    PageUp: day + 7,
    Home: 0,
    End: today,
    Escape: today,
  }[key]
  return next === undefined ? undefined : Math.min(today, Math.max(0, next))
}

export const nearestDay = (x: number, count: number) =>
  Math.min(count - 1, Math.max(0, Math.round(x * (count - 1))))

/** A mark on the line: something that happened to an app, or on the site what brought people in. */
export type LineEvent = Pick<OverviewEvent, 'id' | 'at' | 'date' | 'label'> & {
  kind: OverviewEvent['kind'] | 'app' | 'instagram'
  app: AppSlug | null
}

export interface Pin {
  event: LineEvent
  /** Index of the day the event belongs to. */
  day: number
  /** Index of the day it hangs from; differs from `day` when neighbours share a place. */
  anchor: number
  /** Places to the left of the anchor. */
  shift: number
}

/**
 * Places the events above the line, newest first. Events closer together than `minGap` days would
 * cover each other, so they line up to the left of the newest one. Today belongs to the ball.
 */
export function placePins(
  events: LineEvent[],
  line: DayValue[],
  kinds: LineEvent['kind'][],
  minGap: number,
): Pin[] {
  const index = new Map(line.map((day, i) => [day.date, i]))
  let anchor = line.length - 1
  let shift = 0
  return events
    .flatMap((event) => {
      const day = index.get(event.date)
      return day !== undefined && kinds.includes(event.kind) ? [{ event, day }] : []
    })
    .sort((a, b) => b.day - a.day || b.event.at.localeCompare(a.event.at))
    .map(({ event, day }) => {
      if (anchor - day < minGap * (shift + 1)) shift += 1
      else {
        anchor = day
        shift = 0
      }
      return { event, day, anchor, shift }
    })
}

/** Dates under the line: round days, none under the label of today or cut off at the left edge. */
export function ticksOf(line: DayValue[]): { day: number; label: string }[] {
  const last = line.length - 1
  const step = line.length > 60 ? 15 : line.length > 10 ? 5 : 1
  return line.flatMap(({ date }, day) => {
    const dayOfMonth = Number(date.slice(8))
    const round = dayOfMonth % step === 0 && dayOfMonth <= 30
    const free = day / last > 0.03 && day / last < 0.85
    return round && free ? [{ day, label: formatDay(date) }] : []
  })
}

/** Days with a server outage, for the red bars. */
export const outageDays = (events: OverviewEvent[], app: string) =>
  new Set(events.filter((e) => e.kind === 'down' && e.app === app).map((e) => e.date))

/** When the running outage of an app began; the last check when its event has not arrived yet. */
export function downSince(overview: Overview, app: string): string {
  const start = overview.events
    .filter((event) => event.kind === 'down' && event.app === app)
    .map((event) => event.at)
    .sort()
    .at(-1)
  const checked = overview.apps.find((row) => row.slug === app)?.checkedAt
  return start ?? checked ?? overview.generatedAt
}

/** The days to draw. Before the first measurement all apps together lie flat at zero. */
export function lineOf({
  app,
  line,
  days,
  generatedAt,
}: Pick<Overview, 'app' | 'line' | 'days' | 'generatedAt'>): DayValue[] {
  if (line.length > 0 || app) return line
  const now = Date.parse(generatedAt)
  return Array.from({ length: days }, (_, i) => ({
    date: wibDay(now - (days - 1 - i) * 86_400_000),
    value: 0,
  }))
}
