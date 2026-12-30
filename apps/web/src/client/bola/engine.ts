/**
 * The ball: one fixed element, moved with `transform` only, that follows the page through all
 * scenes and can be taken out of the story at any moment.
 *
 * Adding a scene does not touch this file:
 *
 * 1. Markup: `<section class="adegan" data-adegan="<id>" data-bar="<world>">` with one
 *    `<div class="panggung">` in it (the stage) and, on the stage, an empty element
 *    `data-stasiun` with the place and size of the ball at rest. `--tahan` on the section says how
 *    many screens the stage holds, 1.2 at most. That alone works: the ball leaps to that element
 *    and rests there. Without script or motion the same element is painted as the ball.
 * 2. Behaviour: an `Adegan` (see `scene.ts`) in `client/adegan/<id>.ts`, listed in
 *    `client/motion.ts`. Its `stasiun()` returns the stations in stage pixels, each with the moment
 *    the ball is there (`pada`, in screens) and the way to it (`lewat`: a straight roll, a fall, a
 *    leap, or any curve of your own). The engine joins the stations of all scenes into one path.
 * 3. The result of the ball goes into `mendarat` and `pergi`. They follow the ball itself, so
 *    scrolling, throwing, the keyboard and a jump of the page all give the same result.
 *
 *    export const jar: Adegan = {
 *      id: 'catatsaldo',
 *      stasiun: ({ istirahat, tahan }) => [
 *        { ...istirahat, y: 0, pada: -0.2 },
 *        { ...istirahat, pada: 0.3, lewat: 'jatuh', benturan: { x: 0, y: -1 }, istirahat: true },
 *        { ...istirahat, pada: tahan },
 *      ],
 *      mendarat: (speed) => splash(speed),
 *    }
 *
 * A station with `sendiri` is reached in a leap the ball makes in its own time, so it never hangs in
 * the air when the scroll stops halfway. A scene whose control moves its `data-stasiun` tells the
 * engine with `pindah()`, or lists the control as `tetap`.
 *
 * The page is measured once and again after a resize, never while it scrolls. When nothing moves
 * the engine asks for no frames.
 */
import { bunyi } from '../bunyi'
import {
  camera,
  distanceAt,
  distanceOf,
  type Flight,
  flights,
  join,
  type Knot,
  leapAt,
  leapOf,
  type Path,
  type Place,
  type Point,
  placeAt,
  type Stage,
} from './path'
import { type Body, fly, hold, type World } from './physics'
import { type Adegan, leapIn, type Ukuran } from './scene'
import { FOLLOW, isStill, type Moving, pull, SETTLE, type Spring, STEP } from './spring'
import { matrix, press, relax, round } from './squash'
import { type Event, next, type State } from './state'
import { tuang } from './warna'

/** A script the ball follows by itself, for the opening. Coordinates of the window. */
export interface Naskah {
  /** Seconds. */
  lama: number
  pada(time: number): Point & { r: number; turn: number; benturan?: number }
  selesai(): void
}

interface Scene {
  adegan: Adegan
  section: HTMLElement
  stage: HTMLElement
  ukuran: Ukuran
  /** Top of the stage on the shared sheet. */
  top: number
  /** Where the ball rests: distance along the path, place on the sheet, scroll position. */
  rest: Point & { r: number; distance: number; scroll: number }
  landed?: boolean
}

const HAND: Spring = { stiffness: 1400, damping: 62 }
const TRAVEL: Spring = { stiffness: 900, damping: 60 }
const TRAVEL_TIME = 0.58
const JUMP_TIME = 0.7
const UP: Point = { x: 0, y: -1 }
const FULL = Math.PI * 2
/** Height of the top bar and a little air: a waiting ball does not hide behind it. */
const BAR = 120
/** A finger that waited this long on the ball, in ms, wants the ball and not the page. */
const WAIT = 110

/** One flight. With `goal`, a distance along the path, the ball makes it in its own time. */
interface Leap {
  from: Point
  turn: number
  goal?: number
  up?: number
  time?: number
  /** The small bounce after a landing. */
  again?: boolean
}

const swing = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)

export class Engine {
  state: State = 'mengikuti'
  /** Too slow for extras: letters stay put, later scenes use fewer bodies. */
  hemat = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

  private readonly body: HTMLElement
  private readonly label: HTMLElement
  /** What the ball is called where a scene gives it no name, in the language of the page. */
  private readonly nama: string
  private scenes: Scene[] = []
  private stages: Stage[] = []
  private path: Path = join([])
  private flights: Flight[] = []
  private current?: Scene
  /** The scene at the other end of the way the ball is on. */
  private other?: Scene
  /** Half the width of the element before scaling. */
  private base = 1

  private readonly along: Moving = { value: 0, speed: 0 }
  private readonly shape = round()
  private readonly ball: Body = { x: 0, y: 0, vx: 0, vy: 0, r: 1 }
  private turn = 0

  private frame = 0
  private last = 0
  private scroll = 0
  private trail: { time: number; scroll: number }[] = []
  private readonly pace = { frames: 0, time: 0 }

  private script?: Naskah
  private clock = 0
  private leap?: Leap
  /** How far the ball still is from the line it belongs on, see `rel`. */
  private lift?: Point
  private world?: World
  private slow = 0
  private travel?: { from: number; to: number; time: number }
  private grip?: {
    dx: number
    dy: number
    at: Point
    start: Point & { time: number }
    samples: (Point & { time: number })[]
  }
  /** What the finger on the ball does, once its first movement has told. */
  private takes?: boolean
  /** A finger that pulled past the end of a control and now draws the page. */
  private drawn?: { y: number; scroll: number }
  private value = 0
  private touched = 0

  constructor(
    private readonly element: HTMLElement,
    private readonly adegan: Adegan[],
  ) {
    this.nama = element.getAttribute('aria-label') ?? ''
    this.body = element.querySelector<HTMLElement>('.bola-badan') as HTMLElement
    this.label = element.querySelector<HTMLElement>('.bola-label') as HTMLElement
  }

  /** Puts the ball where the page is now and starts listening. */
  start(script?: Naskah) {
    this.measure()
    this.scroll = window.scrollY
    this.along.value = distanceAt(this.path, this.scroll)
    if (script) {
      this.script = script
      this.state = 'membuka'
      this.clock = 0
    }
    this.last = performance.now()
    if (!script) this.visit(this.along.value, 0)
    this.step(1 / 60)
    this.judge()

    addEventListener('scroll', this.wake, { passive: true })
    addEventListener('wheel', this.interrupt, { passive: true })
    addEventListener('pointerdown', this.interrupt, { passive: true })
    addEventListener('keydown', this.interrupt)
    addEventListener('resize', this.resize, { passive: true })
    const { element } = this
    element.addEventListener('pointerdown', this.grab)
    element.addEventListener('pointermove', this.drag)
    element.addEventListener('pointerup', this.release)
    element.addEventListener('pointercancel', this.cancel)
    element.addEventListener('touchmove', this.finger, { passive: false })
    element.addEventListener('click', this.click)
    element.addEventListener('keydown', this.key)
    element.addEventListener('blur', this.blur)
    this.wake()
  }

  /** Rolls the page and the ball to a scene, through everything in between. */
  pergiKe(id: string): boolean {
    const scene = this.scenes.find(({ section }) => section.id === id)
    if (!scene) return false
    this.send('gulir')
    // Not before the scene fills the window, also when the ball is there earlier.
    const start = this.stages[this.scenes.indexOf(scene)]?.start ?? 0
    this.travel = { from: window.scrollY, to: Math.max(scene.rest.scroll, start), time: 0 }
    this.wake()
    return true
  }

  /** Leaves the resting ball to the physics of its scene, as if a hand had let go of it. */
  lepaskan() {
    if (this.state !== 'mengikuti' || !this.current?.landed) return
    Object.assign(this.ball, { vx: 0, vy: 0 })
    this.send('lepas')
  }

  // Measuring

  private measure() {
    const known = new Map(this.scenes.map((scene) => [scene.section, scene.landed]))
    const scrolled = window.scrollY
    this.base = this.element.offsetWidth / 2
    this.stages = []
    this.scenes = []
    const knots: Knot[] = []
    const rests: { scene: Scene; knot: Knot }[] = []
    let top = 0

    for (const section of document.querySelectorAll<HTMLElement>('[data-adegan]')) {
      const stage = section.firstElementChild as HTMLElement
      const place = stage.querySelector('[data-stasiun]')
      if (!place) continue
      const outer = section.getBoundingClientRect()
      const origin = stage.getBoundingClientRect()
      // Scenes ask again when the ball is thrown: by then the page has scrolled.
      const kotak = (element: Element) => {
        const box = element.getBoundingClientRect()
        const from = stage.getBoundingClientRect()
        return { x: box.x - from.x, y: box.y - from.y, w: box.width, h: box.height }
      }
      const box = kotak(place)
      const hold = outer.height - origin.height
      const ukuran: Ukuran = {
        lebar: origin.width,
        tinggi: origin.height,
        tahan: hold / origin.height,
        istirahat: { x: box.x + box.w / 2, y: box.y + box.h / 2, r: box.w / 2 },
        kotak,
      }
      const start = outer.top + scrolled
      const index = this.stages.length
      // The first scene need not stand at the top of its page.
      if (index === 0) top = start
      const adegan = this.adegan.find(({ id }) => id === section.dataset.adegan) ?? {
        id: section.dataset.adegan ?? '',
        stasiun: leapIn,
      }
      const scene: Scene = {
        adegan,
        section,
        stage,
        ukuran,
        top,
        rest: { x: 0, y: 0, r: 0, distance: 0, scroll: 0 },
        landed: known.get(section),
      }
      for (const stasiun of adegan.stasiun(ukuran)) {
        const { lewat } = stasiun
        const sheet = top
        const knot: Knot = {
          ...stasiun,
          y: stasiun.y + top,
          scene: index,
          scroll: start + stasiun.pada * origin.height,
          lewat:
            typeof lewat === 'function'
              ? (t, dari) => {
                  const point = lewat(t, { x: dari.x, y: dari.y - sheet })
                  return { x: point.x, y: point.y + sheet }
                }
              : lewat,
        }
        knots.push(knot)
        if (stasiun.istirahat) rests.push({ scene, knot })
      }
      this.stages.push({ start, width: origin.width, height: origin.height, hold })
      this.scenes.push(scene)
      top += origin.height
    }

    knots.forEach((knot, i) => {
      const from = knots[i - 1]
      if (!knot.sendiri || !from || from.scene === knot.scene) return
      // It leaves before its last place scrolls out of the window.
      const top = from.y - camera(this.stages, from.scroll) - Math.max(1.5 * from.r, BAR)
      knot.scroll = Math.max(Math.min(knot.scroll, from.scroll + top), from.scroll)
    })
    this.path = join(knots)
    this.flights = flights(this.path).filter(({ a, b }) => b - a > 1)
    for (const { scene, knot } of rests) {
      const { x, y, r, scroll } = knot
      scene.rest = { x, y, r, scroll, distance: distanceOf(this.path, knot) }
    }
    this.current = undefined
    this.other = undefined
  }

  /** Measures again; also for a scene whose own controls move its station. */
  readonly resize = () => {
    this.measure()
    this.scroll = window.scrollY
    this.trail = []
    if (this.state !== 'dipegang') {
      this.along.value = distanceAt(this.path, this.scroll)
      this.along.speed = 0
      if (this.state !== 'membuka') {
        this.state = 'mengikuti'
        this.visit(this.along.value, 0)
      }
    }
    this.wake()
  }

  /** A control of the page moved a station: the ball goes there from where it is. */
  readonly pindah = () => this.relocate()

  /** Takes the ball off its place, to a value of the slider of its scene. */
  pasang(nilai: number) {
    this.value = nilai
    this.name()
    this.send('pasang')
    this.wake()
  }

  private relocate(from?: 'tangan' | 'ketuk') {
    const { along, path } = this
    const before = distanceAt(path, this.scroll)
    const was = placeAt(path, before)
    this.remeasure()
    this.name()
    const target = distanceAt(this.path, this.scroll)
    const place = placeAt(this.path, target)
    const moved = Math.hypot(place.x - was.x, place.y - was.y) > 1
    if (this.state !== 'membuka' && (from || moved)) {
      const adegan = this.current?.adegan
      // Tapped where it lies on its line, it hops on the spot.
      const hops = from === 'ketuk' && !moved && adegan?.rel
      if (adegan?.lompat || hops) this.leapTo(target, false)
      else this.send('kembali')
    }
    if (this.state === 'mengikuti') along.value += target - before
    this.wake()
  }

  /** Measures again after a scene moved its own station; the ball goes there from where it is. */
  private remeasure() {
    const { current } = this
    this.measure()
    this.current = this.scenes.find(({ section }) => section === current?.section)
  }

  // The loop

  readonly wake = () => {
    if (this.frame) return
    this.last = 0
    this.frame = requestAnimationFrame(this.tick)
  }

  private readonly tick = (now: number) => {
    this.frame = 0
    const gap = this.last ? (now - this.last) / 1000 : 1 / 60
    if (this.last) this.watchPace(gap)
    this.last = now
    // Two frames can carry the same time; a speed is a distance divided by it.
    const moving = this.step(Math.min(Math.max(gap, STEP), 1 / 20))
    // A change of state in the step has asked for the next frame already; two would never end.
    if (moving && !this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  /** docs/motion.md: over 24 ms on average in the first 60 frames is a slow device. */
  private watchPace(gap: number) {
    if (this.pace.frames >= 60) return
    this.pace.frames++
    this.pace.time += gap
    if (this.pace.frames === 60 && this.pace.time / 60 > 0.024) this.hemat = true
  }

  /** One frame; false when nothing moves any more. */
  private step(dt: number): boolean {
    const scroll = this.readScroll(dt)
    const target = distanceAt(this.path, scroll)
    const shift = camera(this.stages, scroll)
    const { ball } = this
    let moving = true

    switch (this.state) {
      case 'mengikuti':
        moving = this.follow(target, shift, dt)
        break
      case 'membuka':
        this.play(dt)
        break
      case 'dipegang':
        this.carry(dt)
        break
      case 'dilempar':
        this.throw(dt)
        break
      case 'melompat':
        this.jump(target, shift, dt)
        break
      case 'terpasang':
        moving = this.sit(shift, dt)
        break
      case 'pulang': {
        const place = placeAt(this.path, target)
        const goal = { x: place.x, y: this.onFloor(target, place.y - shift, place.r) }
        this.toward(goal, SETTLE, dt)
        // Its place can leave with the page before it is there.
        ball.y = this.onFloor(target, ball.y, ball.r)
        this.turn += this.lean(place.turn) * (1 - Math.exp(-9 * dt))
        if (this.near(goal, 0.5)) this.arrive(target)
        break
      }
    }

    this.own(this.state === 'mengikuti' ? this.along.value : target)
    this.rail(shift, dt)
    const home = this.current
    if (home && this.state !== 'mengikuti' && this.state !== 'membuka') {
      ball.r += (home.rest.r - ball.r) * (1 - Math.exp(-14 * dt))
    }
    relax(this.shape, dt)
    this.judge(target, shift)
    this.paint()
    return moving || Boolean(this.travel) || !isStill(this.shape.flat, 0, 0.001)
  }

  private readScroll(dt: number): number {
    if (this.travel) {
      this.travel.time += dt
      const t = Math.min(this.travel.time / TRAVEL_TIME, 1)
      window.scrollTo(0, this.travel.from + (this.travel.to - this.travel.from) * swing(t))
      if (t === 1) this.travel = undefined
      this.trail = []
      this.scroll = window.scrollY
      return this.scroll
    }

    const scroll = window.scrollY
    const now = performance.now()
    const before = this.trail[0]?.scroll ?? this.scroll
    this.trail = this.trail.filter(({ time }) => now - time < 100)
    this.trail.push({ time: now, scroll })
    if (Math.abs(scroll - before) > 2 * window.innerHeight) {
      this.trail = []
      this.send('loncat')
    } else if (Math.abs(scroll - this.scroll) > 1) {
      this.send('gulir')
      // What the ball in the hand slid along has moved away with the page.
      if (this.state === 'dipegang') this.world = undefined
    }
    this.scroll = scroll
    return scroll
  }

  private follow(target: number, shift: number, dt: number): boolean {
    const { along, ball, path } = this
    const was = along.value
    const plan = this.plan(target)
    if (plan?.goal !== undefined) {
      this.leapTo(plan.goal, plan.falls)
      return true
    }
    const goal = plan?.halt ?? target
    pull(along, goal, this.travel ? TRAVEL : FOLLOW, dt)
    for (const { a, b } of this.flights) {
      const edge = was <= a && along.value > a ? a : was >= b && along.value < b ? b : undefined
      if (edge === undefined) continue
      along.value = edge
      along.speed *= -0.2
    }

    for (const knot of path.knots) {
      if (!knot.benturan && !knot.dinding) continue
      const at = distanceOf(path, knot)
      if (was < at - 0.01 && along.value >= at) {
        const speed = along.speed
        if (knot.benturan) this.hit(speed, knot.benturan)
        if (knot.dinding && target <= at + 0.5 && speed > 0) {
          along.value = at - (along.value - at) * 0.3
          along.speed = -speed * 0.28
        }
      }
    }

    const place = placeAt(path, along.value)
    const before = placeAt(path, was)
    ball.vx = (place.x - before.x) / dt
    ball.vy = (place.y - before.y) / dt
    ball.x = place.x
    ball.y = this.inside(place, target, shift)
    ball.r = place.r
    const drift = -this.lean(place.turn) * Math.exp(-9 * dt)
    this.turn = place.turn + drift

    if (goal !== target || !isStill(along, target, 0.2) || Math.abs(drift) > 0.003) return true
    along.value = target
    along.speed = 0
    ball.vx = 0
    ball.vy = 0
    return false
  }

  /** What to do when a leap lies between the ball and its target: get to the edge, or leap. */
  private plan(target: number): { halt?: number; goal?: number; falls: boolean } | undefined {
    const { value, speed } = this.along
    const ahead = target > value
    const between = this.flights.filter(({ a, b }) =>
      ahead ? a >= value - 4 && b <= target + 0.5 : b <= value + 4 && a >= target - 0.5,
    )
    const first = ahead ? between[0] : between.at(-1)
    if (!first) return undefined
    const edge = ahead ? first.a : first.b
    const left = Math.abs(edge - value)
    const { y, r } = this.ball
    const seen = y > -r && y < window.innerHeight + r
    if (seen && left > Math.abs(speed) * 0.05 + 4 && left < window.innerHeight) {
      return { halt: edge, falls: false }
    }
    if (!ahead) return { goal: between[0]?.a, falls: false }
    const last = between.find(({ to }) => to.singgah) ?? between.at(-1)
    return { goal: last?.b, falls: last?.to.lewat === 'jatuh' }
  }

  /**
   * After a leap the ball waits on the lower edge of the window until its place has come up. On the
   * way back the page can be faster than the ball, and then it waits there too.
   */
  private onFloor(distance: number, y: number, r: number): number {
    const landed = this.flights.some(({ b }) => Math.abs(distance - b) < 1)
    const back = distanceAt(this.path, this.scroll) < distance - 1
    return landed || back ? Math.min(y, window.innerHeight - r) : y
  }

  private leapTo(goal: number, falls: boolean) {
    const { ball } = this
    const place = placeAt(this.path, goal)
    const y = this.onFloor(goal, place.y - camera(this.stages, this.scroll), place.r)
    this.send('berangkat')
    this.clock = 0
    this.leap = {
      from: { x: ball.x, y: ball.y },
      turn: this.turn,
      goal,
      ...leapOf(y - ball.y, ball.r, falls),
    }
    this.stationAt(goal)?.tuju?.()
    this.name()
  }

  private stationAt(distance: number): Knot | undefined {
    return this.path.knots
      .filter(({ tuju, tiba }) => tuju || tiba)
      .filter((knot) => Math.abs(distanceOf(this.path, knot) - distance) < 1)
      .at(-1)
  }

  /** The ball stands at a distance without having leapt there. */
  private visit(distance: number, speed: number) {
    const knot = this.stationAt(distance)
    knot?.tuju?.()
    knot?.tiba?.(speed)
    if (knot) this.name()
  }

  /** A leap in its own time, with real gravity. */
  private soar(leap: Leap, goal: number, target: number, shift: number, dt: number) {
    const { ball } = this
    const on = Math.abs(target - goal) > 1
    if (on && this.onFloor(goal, placeAt(this.path, goal).y - shift, ball.r) < ball.r) {
      // The page is faster: where it wanted to land is gone, so it makes for the next place.
      this.along.value = goal
      this.along.speed = 0
      const plan = this.plan(target)
      if (plan?.goal !== undefined && plan.goal !== goal) {
        this.leapTo(plan.goal, plan.falls)
        return
      }
    }
    this.clock += dt
    const t = Math.min(this.clock / (leap.time ?? JUMP_TIME), 1)
    const place = placeAt(this.path, goal)
    // A landing place that has scrolled out at the top is met at that edge.
    const end = Math.max(this.onFloor(goal, place.y - shift, place.r), place.r)
    const dy = end - leap.from.y
    const up = Math.max(leap.up ?? 0, -dy)
    const x = leap.from.x + (place.x - leap.from.x) * t
    // A high arc turns at the upper edge instead of leaving the window.
    const y = Math.max(leap.from.y + leapAt(up, dy, t), Math.min(ball.r, leap.from.y + dy))
    ball.vx = (x - ball.x) / dt
    ball.vy = (y - ball.y) / dt
    ball.x = x
    ball.y = y
    this.turn += (ball.vx / ball.r) * dt
    if (t < 1) return
    const speed = Math.hypot(ball.vx, ball.vy)
    this.hit(speed, UP)
    if (!leap.again) {
      this.stationAt(goal)?.tiba?.(speed)
      if (speed > 500 && !on) {
        const high = Math.min(speed / 1600, 1) * ball.r * 0.26
        this.clock = 0
        this.leap = {
          from: { x, y },
          turn: this.turn,
          goal,
          up: high,
          time: 2 * Math.sqrt(high / 1500),
          again: true,
        }
        return
      }
    }
    this.along.value = goal
    this.along.speed = 0
    this.send('sampai')
  }

  /** Every landing and bounce of the ball: it flattens and it sounds. */
  private hit(speed: number, normal: Point) {
    press(this.shape, speed, normal)
    bunyi(this.current?.adegan.bunyi ?? 'mendarat', speed)
  }

  /** Keeps a ball that is off the path on the line of its scene, if that has one. */
  private rail(shift: number, dt: number) {
    const { ball, current, state } = this
    if (!current?.adegan.rel) return
    if (state !== 'dipegang' && state !== 'pulang' && state !== 'terpasang') {
      this.lift = undefined
      return
    }
    const top = current.top - shift
    const on = (x: number, y: number) =>
      (current.adegan.rel as NonNullable<Adegan['rel']>)({ x, y }, current.ukuran)
    const at = { x: ball.x, y: ball.y - top }
    if (!this.lift) {
      const near = on(at.x, at.y)
      this.lift = { x: at.x - near.x, y: at.y - near.y }
    }
    const { lift } = this
    const point = on(at.x - lift.x, at.y - lift.y)
    const fade = Math.exp(-16 * dt)
    lift.x *= fade
    lift.y *= fade
    ball.x = point.x + lift.x
    ball.y = point.y + lift.y + top
  }

  /**
   * Height of the ball in the window. A hard flick leaves it far behind; then it slides along the
   * edge until it has caught up. It leaves the window only on the side where its goal has left it.
   */
  private inside(place: Place, target: number, shift: number): number {
    const y = this.onFloor(this.along.value, place.y - shift, place.r)
    const low = window.innerHeight - place.r
    if (y >= place.r && y <= low) return y
    const goal = placeAt(this.path, target)
    const seen = goal.y - shift
    if (y < place.r) return seen < goal.r ? y : place.r
    return seen > window.innerHeight - goal.r ? y : low
  }

  /** Turn left until the ball stands as if it had rolled here, the short way round. */
  private lean(turn: number): number {
    const left = (turn - this.turn) % FULL
    return left > Math.PI ? left - FULL : left < -Math.PI ? left + FULL : left
  }

  private play(dt: number) {
    const { script, ball } = this
    if (!script) return
    this.clock += dt
    const at = script.pada(Math.min(this.clock, script.lama))
    ball.vx = (at.x - ball.x) / dt
    ball.vy = (at.y - ball.y) / dt
    Object.assign(ball, { x: at.x, y: at.y, r: at.r })
    this.turn = at.turn
    if (at.benturan) this.hit(at.benturan, UP)
    if (this.clock >= script.lama) this.arrive(distanceAt(this.path, this.scroll))
  }

  private toward(goal: Point, spring: Spring, dt: number) {
    const { ball } = this
    const x = { value: ball.x, speed: ball.vx }
    const y = { value: ball.y, speed: ball.vy }
    pull(x, goal.x, spring, dt)
    pull(y, goal.y, spring, dt)
    Object.assign(ball, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
  }

  /** In the hand; in small steps, so that a fast hand cannot pull it through a solid. */
  private carry(dt: number) {
    const { ball, grip, world } = this
    if (!grip) return
    const at = this.reach(grip.at)
    for (let left = dt; left > 1e-6; left -= STEP) {
      this.toward(at, HAND, Math.min(left, STEP))
      hold(ball, world?.solids ?? [])
    }
  }

  /** Where the ball may be for a hand, in the window. */
  private reach(hand: Point): Point & { sisa?: number } {
    const { current } = this
    if (!current?.adegan.batasi) return hand
    const top = this.topOf(current)
    const at = current.adegan.batasi({ x: hand.x, y: hand.y - top }, current.ukuran)
    return { ...at, y: at.y + top }
  }

  /** Top of the stage of a scene in the window. */
  private topOf(scene: Scene): number {
    return scene.top - camera(this.stages, this.scroll)
  }

  private near(goal: Point, distance: number): boolean {
    const { x, y, vx, vy } = this.ball
    return Math.hypot(goal.x - x, goal.y - y) < distance && Math.hypot(vx, vy) < distance * 16
  }

  private throw(dt: number) {
    const { ball, world, current } = this
    if (!world) return
    this.clock += dt
    if (current?.adegan.terbang) {
      const top = this.topOf(current)
      ball.y -= top
      const { benturan, selesai, menetap } = current.adegan.terbang(ball, dt, current.ukuran)
      ball.y += top
      if (benturan) this.hit(benturan.speed, benturan.normal)
      this.turn += (ball.vx / ball.r) * dt
      if (menetap) this.remeasure()
      if (selesai) this.send('lelah')
      return
    }
    const hit = fly(ball, world, dt)
    if (hit) this.hit(hit.speed, hit.normal)
    this.turn += (ball.vx / ball.r) * dt
    this.slow = Math.hypot(ball.vx, ball.vy) < 90 ? this.slow + dt : 0
    if (this.slow > 0.2 || this.clock > 2.6) this.send('lelah')
  }

  private jump(target: number, shift: number, dt: number) {
    const { ball, leap } = this
    if (!leap) return
    if (leap.goal !== undefined) return this.soar(leap, leap.goal, target, shift, dt)
    this.clock += dt
    const t = Math.min(this.clock / JUMP_TIME, 1)
    const place = placeAt(this.path, target)
    const even = swing(t) * 0.4 + t * 0.6
    const x = leap.from.x + (place.x - leap.from.x) * even
    const y =
      leap.from.y + (place.y - shift - leap.from.y) * even - window.innerHeight * t * (1 - t)
    ball.vx = (x - ball.x) / dt
    ball.vy = (y - ball.y) / dt
    ball.x = x
    ball.y = y
    this.turn = leap.turn + (place.turn - leap.turn) * even
    if (t < 1) return
    this.hit(1200, UP)
    this.arrive(target, 1200)
  }

  /** The keyboard holds the ball on its object. */
  private sit(shift: number, dt: number): boolean {
    const scene = this.current
    const kendali = scene?.adegan.kendali
    if (!scene || kendali?.peran !== 'slider') {
      this.send('gulir')
      return true
    }
    const point = kendali.titik(this.value, scene.ukuran)
    const goal = { x: point.x, y: point.y + scene.top - shift }
    const before = this.ball.x
    this.toward(goal, SETTLE, dt)
    this.turn += (this.ball.x - before) / this.ball.r
    if (!this.near(goal, 0.5)) return true
    Object.assign(this.ball, { ...goal, vx: 0, vy: 0 })
    if (this.value === 0) this.arrive(distanceAt(this.path, this.scroll))
    return this.value === 0
  }

  private arrive(distance: number, speed = 0) {
    this.along.value = distance
    this.along.speed = 0
    this.send('sampai')
    this.visit(distance, speed)
  }

  // Scenes

  private own(distance: number) {
    const { leg, along }: Place = placeAt(this.path, distance)
    const { from, to } = this.path.legs[leg] as Path['legs'][number]
    const scene = this.scenes[along < 0.5 ? from.scene : to.scene]
    this.other = this.scenes[along < 0.5 ? to.scene : from.scene]
    if (!scene || scene === this.current) return
    this.current?.adegan.keluar?.()
    this.current = scene
    const { adegan } = scene
    const { style, dataset } = this.element
    dataset.di = adegan.id
    tuang(this.element, adegan.warna ?? '')
    style.setProperty('--cincin', adegan.cincin ?? '')
    style.touchAction = adegan.jari ? 'pan-y' : ''
    this.value = 0
    this.name()
    adegan.masuk?.()
  }

  private name() {
    const { element, current } = this
    const kendali = current?.adegan.kendali
    element.setAttribute('aria-label', kendali?.nama ?? this.nama)
    if (kendali?.peran === 'slider') {
      element.setAttribute('role', 'slider')
      const { langkah = 100, terbalik, tetap } = kendali
      const at = terbalik ? 1 - this.value : this.value
      element.setAttribute('aria-valuemin', String(tetap?.dari ?? 0))
      element.setAttribute('aria-valuemax', String(tetap?.sampai ?? langkah))
      element.setAttribute('aria-valuenow', String(tetap?.nilai() ?? Math.round(at * langkah)))
      element.setAttribute('aria-valuetext', kendali.arti(this.value))
      return
    }
    for (const name of ['role', 'valuemin', 'valuemax', 'valuenow', 'valuetext']) {
      element.removeAttribute(name === 'role' ? name : `aria-${name}`)
    }
  }

  /** Tells every scene whether the ball has reached it. */
  private judge(target = this.along.value, shift = camera(this.stages, this.scroll)) {
    const { ball, state } = this
    if (state === 'membuka') return
    const free = state !== 'mengikuti'
    for (const scene of this.scenes) {
      const { rest, adegan } = scene
      const mine = scene === this.current
      // How far the ball still is from its resting place here; past it counts as there.
      const away =
        free && mine
          ? Math.hypot(ball.x - rest.x, ball.y + shift - rest.y)
          : rest.distance - (free ? target : this.along.value)
      const here = away < rest.r * 0.2 ? true : away > rest.r * 1.5 ? false : scene.landed
      if (here === undefined || here === scene.landed) continue
      const first = scene.landed === undefined
      scene.landed = here
      if (here) adegan.mendarat?.(mine && !first ? Math.hypot(ball.vx, ball.vy) : 0)
      else adegan.pergi?.()
      if (mine) this.name()
    }
    const bebas = state === 'dipegang' || state === 'dilempar'
    const seen = ({ top }: Scene) => ({
      ...ball,
      y: ball.y + shift - top,
      keadaan: state,
      bebas,
    })
    const { current, other } = this
    if (current) current.adegan.tiap?.(seen(current), current.ukuran)
    if (other && other !== current) other.adegan.dekat?.(seen(other), other.ukuran)
  }

  private paint() {
    const { ball, base, element, body, label, shape, turn } = this
    const x = (ball.x - base).toFixed(2)
    const y = (ball.y - base).toFixed(2)
    element.style.transform = `translate3d(${x}px,${y}px,0) scale(${(ball.r / base).toFixed(4)})`
    body.style.transform = matrix(shape, ball.vx, ball.vy, base)
    label.style.transform = `rotate(${turn.toFixed(4)}rad)`
  }

  // Events

  private send(event: Event) {
    const from = this.state
    const to = next(from, event)
    if (from === to && event !== 'lepas') return
    this.state = to
    if (from === 'membuka' && to !== 'membuka') {
      this.script?.selesai()
      this.script = undefined
      // The scene was measured in the pose of the opening.
      this.measure()
    }
    if (to === 'dipegang' || to === 'dilempar') {
      this.clock = 0
      this.slow = 0
      this.world = this.surroundings()
    } else if (to === 'melompat') {
      this.clock = 0
      this.leap = { from: { x: this.ball.x, y: this.ball.y }, turn: this.turn }
      this.value = 0
    } else if (to === 'mengikuti') {
      this.value = 0
      this.name()
    }
    this.wake()
  }

  private surroundings(): World {
    const { current } = this
    const world: World = {
      width: this.stages[0]?.width ?? 0,
      height: window.innerHeight,
      solids: [],
    }
    if (!current) return world
    const top = this.topOf(current)
    for (const solid of current.adegan.rintangan?.(current.ukuran) ?? []) {
      world.solids.push(
        solid.jenis === 'kotak'
          ? { ...solid, y: solid.y + top }
          : {
              ...solid,
              a: { x: solid.a.x, y: solid.a.y + top },
              b: { x: solid.b.x, y: solid.b.y + top },
            },
      )
    }
    return world
  }

  /** The visitor takes over: a journey the page makes by itself stops, and so does the opening. */
  private readonly interrupt = (event: UIEvent) => {
    this.travel = undefined
    if (this.state !== 'membuka' || event.target === this.element) return
    this.send('gulir')
  }

  private readonly grab = (event: PointerEvent) => {
    if (event.button !== 0) return
    const { ball, element } = this
    element.setPointerCapture(event.pointerId)
    this.travel = undefined
    this.touched = event.timeStamp
    const at = { x: event.clientX, y: event.clientY, time: event.timeStamp }
    this.grip = {
      dx: ball.x - at.x,
      dy: ball.y - at.y,
      at: { x: ball.x, y: ball.y },
      start: at,
      samples: [at],
    }
    this.takes = undefined
    this.current?.adegan.pegang?.()
    press(this.shape, 900, UP)
    this.send('pegang')
    this.wake()
  }

  private readonly drag = (event: PointerEvent) => {
    const { grip } = this
    if (this.drawn) window.scrollTo(0, this.drawn.scroll - event.clientY + this.drawn.y)
    if (!grip) return
    grip.at = { x: event.clientX + grip.dx, y: event.clientY + grip.dy }
    grip.samples.push({ x: event.clientX, y: event.clientY, time: event.timeStamp })
    if (grip.samples.length > 12) grip.samples.shift()
    if (event.pointerType === 'touch' && this.reach(grip.at).sisa) {
      this.drawn = { y: event.clientY, scroll: window.scrollY }
      this.drop()
    }
    this.wake()
  }

  /** Lets the page have a finger that swipes along it, see `jari`. */
  private readonly finger = (event: TouchEvent) => {
    const { grip } = this
    const jari = this.current?.adegan.jari
    const touch = event.touches[0]
    if (!jari || !grip || !touch) return
    if (this.takes === undefined) {
      const across = Math.abs(touch.clientX - grip.start.x) > Math.abs(touch.clientY - grip.start.y)
      this.takes = across || (jari === 'tahan' && event.timeStamp - grip.start.time > WAIT)
    }
    if (this.takes && event.cancelable) event.preventDefault()
  }

  /** The hand opens without a throw. */
  private drop() {
    const { current, grip } = this
    if (!grip) return
    this.grip = undefined
    current?.adegan.batal?.()
    this.settle()
    Object.assign(this.ball, { vx: 0, vy: 0 })
    this.send('kembali')
  }

  /** A slider that keeps its value has moved its station. */
  private settle() {
    const kendali = this.current?.adegan.kendali
    if (kendali?.peran !== 'slider' || !kendali.tetap) return
    this.remeasure()
    this.name()
  }

  /** The browser scrolls the page with this finger from here on. */
  private readonly cancel = (event: PointerEvent) => {
    this.touched = event.timeStamp
    this.drawn = undefined
    this.drop()
  }

  private readonly release = (event: PointerEvent) => {
    this.drawn = undefined
    const { grip, ball } = this
    if (!grip) return
    this.grip = undefined
    this.touched = event.timeStamp
    const moved = Math.hypot(event.clientX - grip.start.x, event.clientY - grip.start.y)
    if (moved < 8 && event.timeStamp - grip.start.time < 350) {
      this.push()
      return
    }
    // The speed of the hand over its last 90 ms, none if it stopped before letting go.
    const recent = grip.samples.filter(({ time }) => event.timeStamp - time < 90)
    const first = recent[0]
    const time = first ? (event.timeStamp - first.time) / 1000 : 0
    ball.vx = first && time > 0.004 ? (event.clientX - first.x) / time : 0
    ball.vy = first && time > 0.004 ? (event.clientY - first.y) / time : 0
    const { current } = this
    const top = current ? this.topOf(current) : 0
    if (current?.adegan.lepas?.({ ...ball, y: ball.y - top }, current.ukuran)) {
      this.relocate('tangan')
      return
    }
    this.settle()
    this.send('lepas')
    this.whoosh()
  }

  /** Enter, Space and screen readers click without a pointer. */
  private readonly click = (event: MouseEvent) => {
    if (event.timeStamp - this.touched > 60) this.push()
  }

  private push() {
    const { current, ball } = this
    const speed = current?.adegan.sentuh
      ? current.adegan.sentuh(current.ukuran)
      : { vx: 380, vy: -1250 }
    press(this.shape, 1500, UP)
    if (!speed) {
      this.relocate('ketuk')
      return
    }
    Object.assign(ball, speed)
    this.send('lepas')
    this.whoosh()
  }

  /** A throw is heard, putting the ball down is not. */
  private whoosh() {
    const speed = Math.hypot(this.ball.vx, this.ball.vy)
    if (speed > 600) bunyi('lempar', speed)
  }

  private readonly key = (event: KeyboardEvent) => {
    const kendali = this.current?.adegan.kendali
    if (kendali?.peran !== 'slider') return
    const { tetap, langkah = 10, terbalik } = kendali
    const [low, high, step] = tetap ? [tetap.dari, tetap.sampai, tetap.langkah] : [0, langkah, 1]
    const now = tetap?.nilai() ?? Math.round((terbalik ? 1 - this.value : this.value) * langkah)
    const to = {
      ArrowUp: now + step,
      ArrowRight: now + step,
      ArrowDown: now - step,
      ArrowLeft: now - step,
      Home: low,
      End: high,
    }[event.key]
    if (to === undefined) return
    event.preventDefault()
    const goal = Math.min(Math.max(to, low), high)
    if (tetap) {
      tetap.pilih(goal)
      this.pindah()
    } else this.pasang(terbalik ? 1 - goal / langkah : goal / langkah)
  }

  private readonly blur = () => {
    if (this.state !== 'terpasang') return
    this.send(this.current?.adegan.rel ? 'kembali' : 'lepas')
  }
}
