/**
 * Scene 6: the ball drops into low water, a cord catches it, turns it to ember and pulls it up, and
 * the water rises with it. Pulled by the visitor, it sets the charge limit in steps of five.
 */
import { putar } from '../bola/putar'
import type { Adegan, Bola, Point, Ukuran } from '../bola/scene'
import { isStill, LAND, type Moving, pull, type Spring } from '../bola/spring'
import { celup, tuang, warnaBola } from '../bola/warna'
import { bunyi } from '../bunyi'
import { Permukaan } from './awet-air'

const LOW = 50
const HIGH = 100
const NOTCH = 5
/** docs/motion.md: the spring of water. */
const WATER: Spring = { stiffness: 60, damping: 9 }
/** A float: the water carries it back, and it takes its time to come to rest. */
const FLOAT: Spring = { stiffness: 150, damping: 6.5 }

const find = <T extends Element>(selector: string) =>
  document.querySelector<T>(`.awet ${selector}`) as T

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

/** Gives way more and more slowly, up to `most`. */
const rubber = (far: number, most: number) => most * (1 - Math.exp(-far / (most * 1.6)))

/** Pulls towards the nearest notch, so that the hand feels each one. */
function notched(percent: number): number {
  const notch = Math.round(percent / NOTCH) * NOTCH
  const off = (percent - notch) / (NOTCH / 2)
  return notch + Math.sign(off) * Math.abs(off) ** 1.9 * (NOTCH / 2)
}

export function awet(): Adegan {
  const ball = document.querySelector('#bola') as HTMLElement
  const section = document.querySelector('.awet') as HTMLElement
  const water = find<HTMLElement>('[data-air]')
  const wave = find<SVGPathElement>('[data-permukaan]')
  const dark = find<HTMLElement>('.dalam')
  const cord = find<HTMLElement>('[data-tali]')
  const range = find<HTMLInputElement>('[data-batas]')
  const digits = [...section.querySelectorAll<HTMLElement>('[data-angka]')]
  const inner = digits[1] as HTMLElement
  const still = wave.getAttribute('d') as string
  // The ball is the handle now.
  range.hidden = true

  let limit = Number(range.value)
  let written = limit
  let home = { x: 0, y: 0, r: 1 }
  let size = { lebar: 1, tinggi: 1, u: 1 }
  /** Pixels for one percent, height of the ball at 50, top and drawn length of the cord. */
  let per = 1
  let low = 0
  let hook = 0
  let long = 1
  /** Where the flat edge under the digits is drawn. */
  let flat = 14

  /** The ball has been pulled up; the visitor holds it; the visitor and not the page moved it. */
  let landed = false
  let held = false
  let played = false
  /** The cord has the ball. */
  let caught = false
  let floating = false

  const surface = new Permukaan()
  const level: Moving = { value: 0, speed: 0 }
  let goal = 0
  const end: Moving = { value: 0, speed: 0 }
  let reach = 0
  let angle = 0
  let push = { x: 0, speed: 0 }

  const heightOf = (percent: number) => low - (percent - LOW) * per
  const percentAt = (y: number) => LOW + (low - y) / per

  /** Every notch comes through here, with the speed of the ball in pixels a second. */
  function tick(speed: number) {
    bunyi('takik', Math.max(speed, 300))
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(4)
  }

  /** Every splash comes through here. */
  function splash(speed: number) {
    surface.tarik(home.x / size.lebar, speed / size.u, 0.12)
    if (played && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(10)
    run()
  }

  function write(percent: number) {
    if (percent === written) return
    written = percent
    for (const digit of digits) digit.textContent = String(percent)
    section.toggleAttribute('data-penuh', percent === HIGH)
  }

  function choose(percent: number) {
    limit = clamp(percent, LOW, HIGH)
    section.style.setProperty('--batas', String(limit))
    range.value = String(limit)
    write(limit)
  }

  function paint(quiet: boolean) {
    const off = level.value - home.y
    const { lebar, tinggi, u } = size
    const move = Math.abs(off) < 0.05 ? '' : off.toFixed(1)
    water.style.transform = move && `translate3d(0,${move}px,0)`
    inner.style.transform = move && `translate3d(0,${(-off).toFixed(1)}px,0)`
    wave.setAttribute('d', quiet ? still : surface.ombak())
    dark.style.clipPath = quiet ? '' : surface.tepi(flat, lebar, u, tinggi)
    const share = Math.max(end.value, 0) / long
    cord.style.transform = `rotate(${angle.toFixed(4)}rad) scaleY(${share.toFixed(4)})`
  }

  const run = putar((dt) => {
    if (push.speed) surface.tarik(push.x, push.speed, dt)
    push.speed = 0
    let moving = surface.langkah(dt)
    pull(level, goal, WATER, dt)
    if (isStill(level, goal, 0.3)) Object.assign(level, { value: goal, speed: 0 })
    else moving = true
    if (!caught) {
      pull(end, reach, LAND, dt)
      angle *= Math.exp(-8 * dt)
      if (isStill(end, reach, 0.4)) Object.assign(end, { value: reach, speed: 0 })
      else moving = true
    }
    paint(!moving)
    return moving
  })

  /** The cord reaches for a ball that comes, holds it, and snaps back when the page takes it on. */
  function tie({ x, y, r }: Bola) {
    const dx = x - home.x
    const beside = Math.abs(dx)
    const gone = landed && !played && Math.hypot(dx, y - home.y) > r * 0.7
    caught =
      !gone && beside < (landed || played ? r * 1.2 : 1.5) && y > hook + r && y < low + r * 1.5
    if (caught) {
      const down = y - r * 0.6 - hook
      angle = -Math.atan2(dx, down)
      Object.assign(end, { value: Math.hypot(dx, down), speed: 0 })
    } else reach = !gone && beside < r * 5 && y < low + r * 3 && y > hook ? low - r - hook : 0
  }

  /** On its way in, the ball is straight under the hook only once the cord has it. */
  const onCord = (x: number) => Math.abs(x - home.x) < 1.5

  /** White from Pairdraw, it turns to ember from the cord down as it is pulled. */
  function colour({ x, y }: Bola) {
    if (landed || played) {
      if (warnaBola()) tuang(ball, '', '50% 0%')
      return
    }
    if (!onCord(x) || !section.previousElementSibling?.matches('.pairdraw')) return
    const way = Math.max((low - home.y) * 0.5, 1)
    const share = clamp((low - home.r * 0.1 - y) / way, 0, 1)
    celup(ball, { dasar: '#ffffff', warna: '', share, dari: '50% 0%' })
  }

  /** The hand is off: the limit is what it left. */
  function letGo() {
    held = false
    choose(written)
  }

  return {
    id: 'awet',
    cincin: '#ffffff',
    /** It keeps the colour it comes with until the cord has it, see `colour`. */
    get warna() {
      return warnaBola()
    },
    kendali: {
      peran: 'slider',
      nama: range.getAttribute('aria-label') ?? '',
      titik: () => home,
      arti: () => `${limit}%`,
      tetap: {
        dari: LOW,
        sampai: HIGH,
        langkah: NOTCH,
        nilai: () => limit,
        pilih(percent) {
          if (percent !== limit) tick(per * NOTCH * 8)
          played = true
          choose(percent)
        },
      },
    },

    stasiun({ istirahat, tahan, lebar, tinggi }: Ukuran) {
      const before = size
      const { r } = istirahat
      home = istirahat
      // Read from the drawing, so that the phone and the laptop need no numbers here.
      const step = Number(getComputedStyle(section).getPropertyValue('--per'))
      const laptop = step > 5
      const u = r / (laptop ? 64 : 36)
      size = { lebar, tinggi, u }
      per = step * u
      low = home.y + (limit - LOW) * per
      hook = cord.offsetTop
      long = cord.offsetHeight
      flat = laptop ? 20 : 14
      if (before.lebar !== lebar || before.tinggi !== tinggi) {
        goal = landed ? home.y : low
        Object.assign(level, { value: goal, speed: 0 })
      }
      if (landed || played) goal = home.y
      run()
      return [
        // Into the low water, and up on the cord.
        { x: home.x, y: low, r, pada: 0, lewat: 'ikut', benturan: { x: 0, y: -1 } },
        {
          ...istirahat,
          pada: tahan * 0.62,
          laju: (t) => t * t * (3 - 2 * t),
          istirahat: true,
        },
        { ...istirahat, pada: tahan },
      ]
    },

    keluar() {
      held = false
      played = false
    },

    pegang() {
      held = true
      played = true
      floating = false
    },
    batasi(hand: Point) {
      const { u } = size
      const top = heightOf(HIGH)
      const over = Math.max(top - hand.y, hand.y - low)
      const side = clamp(hand.x - home.x, -400 * u, 400 * u)
      const x = home.x + Math.sign(side) * rubber(Math.abs(side) * 0.3, (side < 0 ? 26 : 9) * u)
      if (over <= 0) return { x, y: heightOf(notched(percentAt(hand.y))) }
      const y = hand.y < top ? top - rubber(over, 46 * u) : low + rubber(over, 20 * u)
      return { x, y, sisa: over > 70 * u ? over : 0 }
    },
    lepas() {
      letGo()
      return false
    },
    batal: letGo,
    sentuh() {
      held = false
      return { vx: 0, vy: 620 * size.u }
    },
    terbang(bola, dt) {
      const x = { value: bola.x, speed: bola.vx }
      const y = { value: bola.y, speed: bola.vy }
      // Thrown, it does not leave its cord.
      if (!floating) y.speed = clamp(y.speed, -900 * size.u, 900 * size.u)
      floating = true
      pull(x, home.x, LAND, dt)
      pull(y, home.y, FLOAT, dt)
      Object.assign(bola, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
      const selesai = isStill(y, home.y, 0.8) && isStill(x, home.x, 0.8)
      if (selesai) {
        floating = false
        played = false
      }
      return { selesai }
    },

    dekat: tie,
    tiap(bola) {
      const { y, vy } = bola
      const was = caught
      tie(bola)
      colour(bola)
      if (held) {
        goal = y
        const now = clamp(Math.round(percentAt(y) / NOTCH) * NOTCH, LOW, HIGH)
        if (now !== written) tick(Math.abs(vy))
        write(now)
      } else if (landed || played) goal = home.y
      else {
        // On its way in: the water stands at 50 until the ball is pulled up.
        const at = onCord(bola.x) ? clamp(y, home.y, low) : low
        if (caught && !was && vy > 0) splash(Math.min(vy * 0.5, 700))
        goal = at
        write(Math.round(percentAt(at)))
      }
      push = { x: bola.x / size.lebar, speed: caught ? vy / size.u : 0 }
      run()
    },

    mendarat(speed) {
      landed = true
      if (held) return
      played = false
      write(limit)
      goal = home.y
      if (speed === 0) Object.assign(level, { value: goal, speed: 0 })
      run()
    },
    pergi() {
      landed = false
      if (played) return
      goal = low
      write(LOW)
      run()
    },
  }
}
