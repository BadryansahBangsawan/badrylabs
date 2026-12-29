import type { OverviewEvent } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { describe, expect, it } from 'vitest'
import {
  curve,
  downSince,
  lineOf,
  nearestDay,
  placePins,
  pointsOf,
  ticksOf,
} from '../src/lib/timeline'

const days = (values: number[]) =>
  values.map((value, i) => ({
    date: new Date(Date.UTC(2026, 11, 29 - (values.length - 1 - i))).toISOString().slice(0, 10),
    value,
  }))
const event = (kind: OverviewEvent['kind'], date: string): OverviewEvent => ({
  id: `${kind}-${date}`,
  app: null,
  kind,
  at: `${date}T03:00:00Z`,
  date,
  label: kind,
})
const month = days(Array.from({ length: 30 }, (_, i) => i))

describe('the line', () => {
  it('starts at zero and ends on today', () => {
    expect(pointsOf(days([0, 5, 10]))).toEqual([
      { x: 0, y: 1 },
      { x: 0.5, y: 0.5 },
      { x: 1, y: 0 },
    ])
  })

  it('lies flat at the bottom when nothing was measured', () => {
    expect(pointsOf(days([0, 0])).every((point) => point.y === 1)).toBe(true)
  })

  it('survives one day and none', () => {
    expect(pointsOf(days([3]))).toEqual([{ x: 1, y: 0 }])
    expect(curve(pointsOf([]))).toBe('')
  })

  it('is level at every day', () => {
    expect(
      curve([
        { x: 0, y: 1 },
        { x: 1, y: 0 },
      ]),
    ).toBe('M0 100C50 100 50 0 100 0')
  })

  it('reads the nearest day and stops at the ends', () => {
    expect(nearestDay(0.51, 30)).toBe(15)
    expect(nearestDay(-2, 30)).toBe(0)
    expect(nearestDay(9, 30)).toBe(29)
  })
})

describe('the pins', () => {
  it('leaves today to the ball', () => {
    const [pin] = placePins([event('build_failed', '2026-12-29')], month, ['build_failed'], 2)
    expect(pin).toMatchObject({ day: 29, anchor: 29, shift: 1 })
  })

  it('lines up neighbours instead of covering them', () => {
    const pins = placePins(
      [event('down', '2026-12-10'), event('release', '2026-12-10'), event('review', '2026-12-20')],
      month,
      ['down', 'release', 'review'],
      2,
    )
    expect(pins.map((pin) => [pin.anchor, pin.shift])).toEqual([
      [20, 0],
      [10, 0],
      [10, 1],
    ])
  })

  it('skips other kinds and days outside the period', () => {
    const events = [event('up', '2026-12-10'), event('down', '2026-10-01')]
    expect(placePins(events, month, ['down'], 2)).toEqual([])
  })
})

describe('the dates', () => {
  it('match the drawing for a month', () => {
    expect(ticksOf(month).map((tick) => tick.label)).toEqual([
      '5 Des',
      '10 Des',
      '15 Des',
      '20 Des',
    ])
  })
})

describe('the first day', () => {
  it('draws a flat line that ends today when nothing was measured yet', () => {
    const { empty } = samples.getOverview
    const line = lineOf(empty)
    expect(line).toHaveLength(empty.days)
    expect(line.at(-1)).toEqual({ date: '2026-12-29', value: 0 })
    expect(line.every((day) => day.value === 0)).toBe(true)
  })

  it('invents no line for an app without users', () => {
    expect(lineOf({ ...samples.getOverview.app, app: 'pairdraw', line: [] })).toEqual([])
  })
})

describe('an outage', () => {
  it('counts from its newest event, or from the last check', () => {
    const overview = samples.getOverview.normal
    expect(downSince(overview, 'catatkerja')).toBe('2026-12-08T20:12:00Z')
    expect(downSince({ ...overview, events: [] }, 'catatkerja')).toBe('2026-12-29T12:40:00Z')
  })
})
