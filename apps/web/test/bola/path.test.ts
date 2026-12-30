import { describe, expect, it } from 'vitest'
import {
  camera,
  distanceAt,
  distanceOf,
  flights,
  join,
  type Knot,
  leapAt,
  leapOf,
  placeAt,
  type Stage,
} from '../../src/client/bola/path'

const stages: Stage[] = [
  { start: 0, width: 1000, height: 800, hold: 400 },
  { start: 1200, width: 1000, height: 800, hold: 800 },
]

const knot = (x: number, y: number, scroll: number, rest: Partial<Knot> = {}): Knot => ({
  x,
  y,
  r: 50,
  pada: 0,
  scene: 0,
  scroll,
  ...rest,
})

describe('camera', () => {
  it('stands still while a scene holds and moves with the page otherwise', () => {
    expect([0, 200, 400, 600, 1200, 1500, 2000, 2100].map((y) => camera(stages, y))).toEqual([
      0, 0, 0, 200, 800, 800, 800, 900,
    ])
  })
})

describe('the path', () => {
  const start = knot(100, 750, 0)
  const edge = knot(500, 750, 400)
  const land = knot(600, 950, 700, { lewat: 'jatuh' })
  const corner = knot(300, 1250, 1600, { laju: (t) => t * t })
  const stay = knot(300, 1250, 2000)
  const path = join([start, edge, land, corner, stay])

  it('meets every station at its scroll position', () => {
    for (const station of [start, edge, land, corner, stay]) {
      const place = placeAt(path, distanceAt(path, station.scroll))
      expect(place.x).toBeCloseTo(station.x)
      expect(place.y).toBeCloseTo(station.y)
    }
  })

  it('never goes back while the page goes forward', () => {
    let last = -1
    for (let scroll = -100; scroll <= 2200; scroll += 7) {
      const now = distanceAt(path, scroll)
      expect(now).toBeGreaterThanOrEqual(last)
      last = now
    }
  })

  it('falls faster and faster', () => {
    const y = (scroll: number) => placeAt(path, distanceAt(path, scroll)).y
    expect(y(550) - y(400)).toBeCloseTo(50, 0)
    expect(y(700) - y(550)).toBeCloseTo(150, 0)
  })

  it('stays in the window on a hop that goes along with the page', () => {
    // From the end of the first scene to the moment the second one fills the window.
    const over = join([knot(100, 700, 400), knot(700, 1100, 1200, { lewat: 'ikut' })])
    for (let scroll = 400; scroll <= 1200; scroll += 20) {
      const y = placeAt(over, distanceAt(over, scroll)).y - camera(stages, scroll)
      expect(y).toBeGreaterThan(50)
      expect(y).toBeLessThanOrEqual(701)
    }
  })

  it('spends the way as its pace says', () => {
    const half = placeAt(path, distanceAt(path, 1150))
    expect(half.x).toBeCloseTo(600 - 300 / 4)
  })

  it('stays at a station while the scene holds', () => {
    expect(distanceAt(path, 1600)).toBeCloseTo(distanceAt(path, 1999))
    expect(distanceAt(path, 1700)).toBeCloseTo(distanceOf(path, corner))
  })

  it('turns the ball by the distance it rolls, back again on the way back', () => {
    expect(placeAt(path, distanceAt(path, 400)).turn).toBeCloseTo(400 / 50)
    const there = join([knot(0, 0, 0), knot(314, 0, 1), knot(0, 0, 2)])
    expect(placeAt(there, there.length).turn).toBeCloseTo(0)
  })

  it('goes straight on past its ends, so an overshoot has somewhere to go', () => {
    expect(placeAt(path, -20)).toMatchObject({ x: 80, y: 750 })
  })

  it('changes the size of the ball between stations', () => {
    const grow = join([knot(0, 0, 0, { r: 40 }), knot(100, 0, 1, { r: 80 })])
    expect(placeAt(grow, 50).r).toBeCloseTo(60)
  })

  it('leaps over both ends and lands on the station', () => {
    const leap = join([knot(0, 500, 0), knot(200, 900, 1, { lewat: 'lompat' })])
    const ys = Array.from({ length: 41 }, (_, i) => placeAt(leap, (leap.length * i) / 40).y)
    expect(Math.min(...ys)).toBeLessThan(410)
    expect(placeAt(leap, leap.length).y).toBeCloseTo(900)
  })

  it('follows a curve of the scene', () => {
    const lewat = (t: number) => ({ x: Math.sin(t * Math.PI) * 100, y: 100 * t })
    const curve = join([knot(0, 0, 0), knot(0, 100, 1, { lewat })])
    expect(placeAt(curve, curve.length / 2).x).toBeCloseTo(100, 0)
  })
})

describe('a leg the ball makes in its own time', () => {
  const row = knot(100, 200, 0)
  const next = knot(100, 330, 300, { lewat: 'lompat', sendiri: true })
  const stay = knot(100, 330, 600)
  const path = join([row, next, stay])

  it('waits at its start until the scroll is at the goal, never in the air', () => {
    const [flight] = flights(path)
    expect(flight?.a).toBe(0)
    for (const scroll of [0, 150, 299]) expect(distanceAt(path, scroll)).toBe(0)
    for (const scroll of [300, 450]) expect(distanceAt(path, scroll)).toBeCloseTo(flight?.b ?? 0)
  })

  it('leaps over both ends, or drops off without going up', () => {
    for (const [dy, falls] of [
      [130, false],
      [-130, false],
      [130, true],
      [0, false],
    ] as const) {
      const { up, time } = leapOf(dy, 40, falls)
      expect(leapAt(up, dy, 0)).toBeCloseTo(0)
      expect(leapAt(up, dy, 1)).toBeCloseTo(dy)
      const top = Math.min(...Array.from({ length: 101 }, (_, i) => leapAt(up, dy, i / 100)))
      expect(top).toBeCloseTo(falls ? 0 : Math.min(0, dy) - 52, 0)
      expect(time).toBeGreaterThan(0.2)
      expect(time).toBeLessThan(0.65)
    }
  })

  it('gives a curve the point it starts from', () => {
    const curve = join([
      row,
      knot(500, 200, 300, { lewat: (t, from) => ({ x: from.x + 400 * t, y: from.y }) }),
    ])
    expect(placeAt(curve, 0)).toMatchObject({ x: 100, y: 200 })
  })
})
