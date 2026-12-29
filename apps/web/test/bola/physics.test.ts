import { describe, expect, it } from 'vitest'
import { type Body, fly, hold, type World } from '../../src/client/bola/physics'
import { FOLLOW, type Moving, pull } from '../../src/client/bola/spring'
import { matrix, press, relax, round } from '../../src/client/bola/squash'

const world: World = { width: 1000, height: 800, solids: [] }
const ball = (rest: Partial<Body> = {}): Body => ({ x: 500, y: 100, vx: 0, vy: 0, r: 50, ...rest })
const seconds = (body: Body, place: World, time: number) => {
  for (let t = 0; t < time; t += 1 / 60) fly(body, place, 1 / 60)
}

describe('a thrown ball', () => {
  it('bounces lower and lower and comes to rest on the floor', () => {
    const body = ball()
    seconds(body, world, 4)
    expect(body.y).toBeCloseTo(750, 0)
    expect(Math.abs(body.vy)).toBeLessThan(60)
  })

  it('stays inside the window however hard it is thrown', () => {
    const body = ball({ vx: 90000, vy: -70000 })
    for (let i = 0; i < 240; i++) {
      fly(body, world, 1 / 60)
      expect(body.x).toBeGreaterThanOrEqual(50)
      expect(body.x).toBeLessThanOrEqual(950)
      expect(body.y).toBeGreaterThanOrEqual(50)
      expect(body.y).toBeLessThanOrEqual(750)
    }
  })

  it('tells how hard it hit and where from', () => {
    const body = ball({ y: 740, vy: 900 })
    const hit = fly(body, world, 1 / 60)
    expect(hit?.normal).toEqual({ x: 0, y: -1 })
    expect(hit?.speed).toBeGreaterThan(900)
  })

  it('rolls down a check into its corner', () => {
    const arms: World = {
      ...world,
      solids: [
        { jenis: 'batang', a: { x: 200, y: 400 }, b: { x: 400, y: 600 }, tebal: 100 },
        { jenis: 'batang', a: { x: 400, y: 600 }, b: { x: 1000, y: 0 }, tebal: 100 },
      ],
    }
    const body = ball({ x: 700, y: 100 })
    seconds(body, arms, 3)
    expect(body.x).toBeCloseTo(400, -1)
    expect(body.y).toBeCloseTo(600 - 100 * Math.SQRT2, -1)
  })

  it('does not let a hand pull it through a check, but along it', () => {
    const arm = { jenis: 'batang', a: { x: 0, y: 800 }, b: { x: 800, y: 0 }, tebal: 100 } as const
    const body = ball({ x: 330, y: 330, vx: 500, vy: 300 })
    hold(body, [{ ...arm, padat: true }])
    expect((800 - body.x - body.y) * Math.SQRT1_2).toBeCloseTo(100)
    // What is left of the speed runs along the arm.
    expect(body.vx + body.vy).toBeCloseTo(0)
    expect(body.vx).toBeCloseTo(100)

    const free = ball({ x: 330, y: 330 })
    hold(free, [arm])
    expect(free).toMatchObject({ x: 330, y: 330 })
  })

  it('bounces off a letter and lets the letter know', () => {
    let force = 0
    const letter = { jenis: 'kotak', x: 450, y: 300, w: 100, h: 100 } as const
    const body = ball({ y: 240, vy: 600 })
    fly(body, { ...world, solids: [{ ...letter, kena: (speed) => (force = speed) }] }, 1 / 30)
    expect(force).toBeGreaterThan(600)
    expect(body.vy).toBeLessThan(0)
  })
})

describe('springs and shape', () => {
  it('overshoots a little and settles, the same at 30 and at 120 frames', () => {
    const at = (fps: number) => {
      const thing: Moving = { value: 0, speed: 0 }
      let most = 0
      for (let i = 0; i < fps; i++) {
        pull(thing, 100, FOLLOW, 1 / fps)
        most = Math.max(most, thing.value)
      }
      return { end: thing.value, most }
    }
    expect(at(30).end).toBeCloseTo(at(120).end, 1)
    expect(at(120).most).toBeGreaterThan(100)
    expect(at(120).end).toBeCloseTo(100, 0)
  })

  it('never squashes more than 12%', () => {
    const shape = round()
    press(shape, 99999, { x: 0, y: -1 })
    for (let i = 0; i < 60; i++) {
      relax(shape, 1 / 60)
      const [a, b, , d] = matrix(shape, 9000, 9000, 100)
        .slice(7)
        .split(',')
        .map(Number.parseFloat) as [number, number, number, number]
      expect(Math.hypot((a - d) / 2, b)).toBeLessThanOrEqual(0.1201)
    }
    expect(shape.flat.value).toBeCloseTo(0, 1)
  })
})
