/**
 * Scene 5: the ball drops onto the square, turns white, and the cursor of the agent pulls it along
 * while the curve draws itself behind it. Dragged by the visitor, the curve bends with it.
 */

import { putar } from '../bola/putar'
import type { Adegan, Bola, Point, Ukuran } from '../bola/scene'
import { FOLLOW, isStill, LAND, type Moving, pull, type Spring } from '../bola/spring'
import { celup, warnaBola } from '../bola/warna'
import { garisKurva, kurva, titikKurva, UJUNG } from './pairdraw-kurva'

const cari = <T extends Element>(selector: string) =>
  document.querySelector<T>(`.pairdraw ${selector}`) as T

const PUTIH = '#ffffff'
/** Where on the curve the ball touches down, and its radius there, in units of the drawing. */
const TOUCH = 0.262
const SMALL = 104
/** Share of the way that follows the curve; the rest is straight. */
const BEND = 0.8
const AGENT: Spring = { stiffness: 620, damping: 44 }

const still = kurva(UJUNG)

/** Where the ball is on its way from the square to the end. */
function onTheWay(t: number): Point {
  if (t < BEND) return titikKurva(still, TOUCH + ((1 - TOUCH) * t) / BEND)
  return { x: still.b.x + ((UJUNG.x - still.b.x) * (t - BEND)) / (1 - BEND), y: UJUNG.y }
}

/** Length of the curve up to each of 60 points on it, as a share of all of it. */
const shares = (() => {
  const points = Array.from({ length: 61 }, (_, i) => ({ ...titikKurva(still, i / 60), far: 0 }))
  points.forEach((point, i) => {
    const before = points[i - 1]
    if (before) point.far = before.far + Math.hypot(point.x - before.x, point.y - before.y)
  })
  const all = points.at(-1)?.far ?? 1
  return points.map((point) => ({ ...point, far: point.far / all }))
})()

/** A cursor on two springs. */
class Kursor {
  private readonly x: Moving = { value: 0, speed: 0 }
  private readonly y: Moving = { value: 0, speed: 0 }
  goal: Point = { x: 0, y: 0 }

  constructor(
    private readonly element: HTMLElement,
    private readonly spring: Spring,
  ) {}

  put(at: Point) {
    this.goal = at
    Object.assign(this.x, { value: at.x, speed: 0 })
    Object.assign(this.y, { value: at.y, speed: 0 })
    this.paint()
  }

  step(dt: number): boolean {
    pull(this.x, this.goal.x, this.spring, dt)
    pull(this.y, this.goal.y, this.spring, dt)
    const moving = !isStill(this.x, this.goal.x, 0.2) || !isStill(this.y, this.goal.y, 0.2)
    if (!moving) this.put(this.goal)
    this.paint()
    return moving
  }

  private paint() {
    this.element.style.transform = `translate3d(${this.x.value.toFixed(1)}px,${this.y.value.toFixed(1)}px,0)`
  }
}

export function pairdraw(): Adegan {
  const section = document.querySelector('.pairdraw') as HTMLElement
  const ball = document.querySelector('#bola') as HTMLElement
  const board = cari<HTMLElement>('[data-bidang]')
  const curve = cari<SVGPathElement>('[data-kurva]')
  const handles = cari<SVGGElement>('[data-handel]')
  const arms = [...handles.querySelectorAll('line')]
  const knobs = [...handles.querySelectorAll('rect')]
  const ring = cari<HTMLElement>('[data-seleksi]')
  const label = cari<HTMLElement>('[data-xy]')
  const end = cari<HTMLButtonElement>('[data-ujung]')
  const you = cari<HTMLElement>('[data-kursor="kamu"]')
  const agent = new Kursor(cari('[data-kursor="agen"]'), AGENT)
  const guest = new Kursor(you, FOLLOW)

  // The ball is the handle now, and the cursor of the visitor has to lie over it.
  end.tabIndex = -1
  end.setAttribute('aria-hidden', 'true')
  const bed = you.parentElement as HTMLElement
  cari('.lembar-atas').appendChild(you)

  let k = 1
  let corner: Point = { x: 0, y: 0 }
  let home: Point = { x: 0, y: 0 }
  let guestHome: Point = { x: 0, y: 0 }
  /** The ball has been at the end: from then on the curve stays whole. */
  let done = false
  /** The visitor moved the ball, not the page. */
  let played = false
  let seen = ''
  let touched = false
  let height = 0
  /** It is in the hand or on its way back from it. */
  let flying = false

  const run = putar((dt) => {
    const a = agent.step(dt)
    const b = guest.step(dt)
    return a || b
  })

  const units = ({ x, y }: Point): Point => ({ x: (x - corner.x) / k, y: (y - corner.y) / k })
  const pixels = ({ x, y }: Point): Point => ({ x: corner.x + x * k, y: corner.y + y * k })

  function draw(at: Point, share: number) {
    const shape = kurva(at)
    const text = share < 1 ? garisKurva(still) : garisKurva(shape)
    const key = `${text}${share.toFixed(3)}`
    if (key === seen) return
    seen = key
    curve.setAttribute('d', text)
    curve.style.strokeDasharray = share < 1 ? `${share.toFixed(3)} 2` : ''
    curve.style.visibility = share > 0 ? '' : 'hidden'
    if (!played) return
    const { a, p, q, b } = shape
    const size = 13 / k
    for (const [i, [from, to]] of [
      [a, p],
      [b, q],
    ].entries() as IterableIterator<[number, [Point, Point]]>) {
      const arm = arms[i] as SVGLineElement
      arm.setAttribute('x1', from.x.toFixed(1))
      arm.setAttribute('y1', from.y.toFixed(1))
      arm.setAttribute('x2', to.x.toFixed(1))
      arm.setAttribute('y2', to.y.toFixed(1))
      const knob = knobs[i] as SVGRectElement
      knob.setAttribute('x', (to.x - size / 2).toFixed(1))
      knob.setAttribute('y', (to.y - size / 2).toFixed(1))
      knob.setAttribute('width', size.toFixed(1))
      knob.setAttribute('height', size.toFixed(1))
    }
    label.textContent = `${Math.round(at.x)}, ${Math.round(at.y)}`
  }

  /** Everything that hangs on the end of the curve. */
  function atEnd(at: Point, share: number, size = 1) {
    draw(at, share)
    const move = `translate3d(${((at.x - UJUNG.x) * k).toFixed(1)}px,${((at.y - UJUNG.y) * k).toFixed(1)}px,0)`
    const turn = (at.x - UJUNG.x + at.y - UJUNG.y) / 300
    ring.style.transform = `${move} rotate(${turn.toFixed(3)}rad) scale(${size.toFixed(3)})`
    ring.style.opacity = share > 0 ? '1' : '0'
    label.style.transform = move
  }

  function play(on: boolean) {
    if (played === on) return
    played = on
    if (on) done = true
    seen = ''
    section.toggleAttribute('data-tarik', on)
  }

  /** How much of the curve lies behind a ball that is pulled along it. */
  function drawn(at: Point): number {
    if (at.x > still.b.x) return 1
    let best = shares[0] as (typeof shares)[number]
    let near = Number.POSITIVE_INFINITY
    for (const share of shares) {
      const far = Math.hypot(share.x - at.x, share.y - at.y)
      if (far < near) {
        near = far
        best = share
      }
    }
    // In the air over the square nothing is drawn yet.
    return near < 30 ? Math.min(best.far, 0.999) : 0
  }

  section.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch') return
      point(event)
    },
    { passive: true },
  )
  section.addEventListener('pointerleave', (event) => {
    // The ball lies over the scene, not in it.
    if (event.relatedTarget === ball || ball.contains(event.relatedTarget as Node | null)) return
    guest.goal = guestHome
    run()
  })
  const point = ({ clientX, clientY }: PointerEvent) => {
    const { top } = board.parentElement?.getBoundingClientRect() ?? { top: 0 }
    guest.goal = { x: clientX + 9, y: clientY - top + 11 }
    run()
  }
  const overBall = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') point(event)
  }

  /** The ball touches the square: every impact here comes through this. */
  function touchDown() {
    touched = true
    ring.firstElementChild?.animate(
      { transform: ['scale(0.6)', 'scale(1.08)', 'scale(1)'] },
      { duration: 340, easing: 'ease-out' },
    )
  }

  /** On this page the ember would not be seen: the ball is white as far as it is on it. */
  const dip = ({ y, r }: Bola) => {
    const above = (y + r) / (2 * r)
    const below = (height - y + r) / (2 * r)
    const share = Math.min(above, below)
    // The cord of Awet takes it over while it is still white.
    if (above > 1 && below < 1 && section.nextElementSibling?.matches('.awet')) return
    celup(ball, { dasar: '', warna: PUTIH, share, dari: above < below ? '50% 100%' : '50% 0%' })
  }

  return {
    id: 'pairdraw',
    cincin: '#0a0a0b',
    /** It keeps the colour it comes with until it is on the page, see `dip`. */
    get warna() {
      return warnaBola()
    },
    kendali: {
      peran: 'slider',
      nama: end.getAttribute('aria-label') ?? '',
      titik(value) {
        if (value > 0) play(true)
        return pixels({ x: UJUNG.x - 70 * value, y: UJUNG.y + 330 * value })
      },
      arti: (value) =>
        `x ${Math.round(UJUNG.x - 70 * value)}, y ${Math.round(UJUNG.y + 330 * value)}`,
    },

    stasiun(ukuran: Ukuran) {
      const { istirahat, tahan } = ukuran
      height = ukuran.tinggi
      const box = ukuran.kotak(board)
      k = box.w / 624
      corner = { x: box.x, y: box.y }
      home = { x: istirahat.x, y: istirahat.y }
      const frame = ukuran.kotak(bed)
      const u = you.offsetWidth === 0 ? 0 : box.w / 624
      guestHome = { x: frame.x + frame.w - 8 * u, y: frame.y + frame.h + 3 * u }
      guest.put(guestHome)
      seen = ''
      const down = { ...pixels(onTheWay(0)), r: SMALL * k }
      const up = { x: 0, y: -1 }
      return [
        { ...down, y: down.y - down.r * 2.2, pada: 0, lewat: 'ikut' },
        { ...down, pada: tahan * 0.24, lewat: 'jatuh', benturan: up },
        {
          ...istirahat,
          pada: tahan * 0.62,
          lewat: (t) => pixels(onTheWay(t)),
          laju: (t) => t * t * (3 - 2 * t),
          istirahat: true,
        },
        { ...istirahat, pada: tahan },
      ]
    },

    masuk: () => ball.addEventListener('pointermove', overBall, { passive: true }),
    keluar() {
      ball.removeEventListener('pointermove', overBall)
      play(false)
      if (done) atEnd(UJUNG, 1)
    },

    pegang: () => play(true),
    sentuh() {
      play(true)
      return { vx: -1500 * k, vy: 1900 * k }
    },
    terbang(bola, dt) {
      const x = { value: bola.x, speed: bola.vx }
      const y = { value: bola.y, speed: bola.vy }
      pull(x, home.x, LAND, dt)
      pull(y, home.y, LAND, dt)
      Object.assign(bola, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
      const far = Math.hypot(bola.x - home.x, bola.y - home.y)
      const selesai = far < 1 && Math.hypot(bola.vx, bola.vy) < 24
      if (selesai) play(false)
      return { selesai }
    },

    dekat: dip,
    tiap(bola) {
      flying = bola.bebas
      dip(bola)
      const begun = done || drawn(units(bola)) > 0
      if (begun && !touched) touchDown()
      touched = begun
      // When the page takes the ball on, the end of the curve stays behind.
      const at = done && !played ? UJUNG : units(bola)
      atEnd(at, done ? 1 : drawn(at), Math.min(bola.r / (120 * k), 1))
      const dx = (at.x - UJUNG.x) * k
      const dy = (at.y - UJUNG.y) * k

      // The agent goes ahead of what it pulls, and steps back when the visitor takes over.
      const lead = (speed: number) =>
        Math.min(Math.max(speed * 0.05, -46), 46) * Math.min(k * 1.4, 1)
      if (played) agent.goal = { x: dx + 26 * k, y: dy + 74 * k }
      else if (touched) agent.goal = { x: dx + lead(bola.vx), y: dy + lead(bola.vy) }
      else {
        const wait = pixels(onTheWay(0))
        agent.goal = { x: wait.x - home.x, y: wait.y - home.y }
      }
      run()
    },

    mendarat(speed) {
      done = true
      if (flying) return
      play(false)
      if (speed === 0) atEnd(UJUNG, 1)
    },
    pergi() {
      if (played) return
      done = false
      atEnd(onTheWay(0), 0)
      const wait = onTheWay(0)
      agent.put({ x: (wait.x - UJUNG.x) * k, y: (wait.y - UJUNG.y) * k })
    },
  }
}
