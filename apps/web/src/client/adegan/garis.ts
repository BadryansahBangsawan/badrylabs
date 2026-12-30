/** Scene 8: the ball draws the line of the last thirty days and reads its days. */
import gsap from 'gsap'
import type { Adegan, Bola, Point, Stasiun, Ukuran } from '../bola/scene'
import { hariGaris } from '../hari'

/** Part of the scroll, in screens, in which the ball draws the line. */
const START = 0.03
const END = 0.8
/** How much longer a pixel uphill takes than a flat one. */
const HEAVY = 1.3

const find = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(`.garis ${selector}`) as T

/** Height of the line between two days, flat at both, for a place between them. */
function between(a: Point, b: Point, x: number): number {
  const goal = Math.min(Math.max((x - a.x) / (b.x - a.x), 0), 1)
  let [low, high] = [0, 1]
  for (let i = 0; i < 22; i++) {
    const t = (low + high) / 2
    if (1.5 * t * (1 - t) + t ** 3 < goal) low = t
    else high = t
  }
  return a.y + (b.y - a.y) * (3 * low ** 2 - 2 * low ** 3)
}

export function garis(pasang: (nilai: number) => void): Adegan {
  const english = document.documentElement.lang === 'en'
  const chart = find('[data-grafik]')
  const picture = chart.querySelector('svg') as SVGElement
  const total = find('[data-jumlah]')
  const today = find('[data-hari]')
  const label = find('[data-baca]')
  const { values, number, points: drawn, read } = hariGaris(chart)
  const last = values.length - 1
  const top = Math.max(...values)
  /** The highest day; none when nothing happened, and today has nowhere to jump to. */
  const peak = top > 0 && values.indexOf(top) < last ? values.indexOf(top) : -1
  let sum = 0
  const sums = values.map((value) => {
    sum += value
    return sum
  })
  const pins = [...chart.querySelectorAll<HTMLElement>('[data-tanda]')].map((pin) => ({
    x: Number(pin.style.getPropertyValue('--x')),
    stem: pin.querySelector('[data-tangkai]') as HTMLElement,
    flag: pin.querySelector('p') as HTMLElement,
    up: false,
  }))

  let days: Point[] = []
  let origin: Point = { x: 0, y: 0 }
  let half = 0
  let shown = ''
  let day = -1
  let whole = false
  /** The ball is in this scene, has touched the line, lies at its end. */
  let here = false
  let open = false
  let landed = false

  for (const { stem, flag } of pins) {
    gsap.set(stem, { scaleY: 0, transformOrigin: '50% 100%' })
    gsap.set(flag, { scale: 0, transformOrigin: '18px 100%' })
  }
  gsap.set(today, { scale: 0 })
  // The ball is the slider now; the input stays for a page without it.
  const input = chart.querySelector('input') as HTMLInputElement
  input.tabIndex = -1
  input.setAttribute('aria-hidden', 'true')
  input.style.pointerEvents = 'none'

  function dayAt(x: number): number {
    const gap = ((days[last] as Point).x - (days[0] as Point).x) / Math.max(last, 1)
    return Math.min(Math.max(Math.round((x - (days[0] as Point).x) / gap), 0), last)
  }

  const clamp = (x: number) => Math.min(Math.max(x, (days[0] as Point).x), (days[last] as Point).x)

  function heightAt(x: number): number {
    const i = Math.min(Math.max(days.findIndex((point) => point.x > x) - 1, 0), last)
    const at = x >= (days[last] as Point).x ? last - 1 : i
    return between(days[at] as Point, days[at + 1] as Point, x)
  }

  /** Draws the line up to a place, with the number and the pins that belong to it. */
  function draw(x: number) {
    const [from, to] = [(days[0] as Point).x, (days[last] as Point).x]
    const part = Math.min(Math.max((x - from) / (to - from), 0), 1)
    picture.style.clipPath =
      part < 1 ? `inset(-100% ${(100 - part * 100).toFixed(2)}% -900% -5%)` : ''
    const at = part * last
    const i = Math.floor(at)
    const sum = (sums[i] as number) + (values[i + 1] ?? 0) * (at - i)
    const text = number.format(Math.round(open ? sum : 0))
    if (text !== shown) total.textContent = text
    shown = text
    for (const pin of pins) {
      const up = open && part >= pin.x - 0.001
      if (up === pin.up) continue
      pin.up = up
      const ease = up ? 'back.out(2.2)' : 'power2.in'
      gsap.to(pin.stem, { scaleY: up ? 1 : 0, duration: up ? 0.3 : 0.15, ease, overwrite: true })
      gsap.to(pin.flag, {
        scale: up ? 1 : 0,
        duration: up ? 0.45 : 0.15,
        delay: up ? 0.08 : 0,
        ease,
        overwrite: true,
      })
    }
  }

  /** The ball has not come to the line yet. */
  function clear() {
    open = false
    draw(Number.NEGATIVE_INFINITY)
    finish(false)
  }

  function finish(to: boolean) {
    if (to === whole) return
    whole = to
    gsap.to(today, {
      scale: to ? 1 : 0,
      duration: to ? 0.4 : 0.15,
      ease: to ? 'back.out(2)' : 'power2.in',
      overwrite: true,
    })
  }

  function tell(ball: Bola | undefined, ukuran: Ukuran) {
    label.style.visibility = ball ? 'visible' : 'hidden'
    if (!ball) {
      day = -1
      return
    }
    const now = dayAt(ball.x)
    if (now !== day) {
      day = now
      label.textContent = read(now)
      // The slider says the day too; it goes back to today with the ball.
      if (ball.keadaan === 'dipegang') pasang(1 - now / last)
    }
    const x = Math.min(Math.max(ball.x, half + 8), ukuran.lebar - half - 8) - origin.x
    const y = ball.y - origin.y - ball.r * 1.35
    label.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`
  }

  // Not only the ball: a tap on the line calls it to that day.
  chart.addEventListener('click', (event) => {
    if (here && last > 0) pasang(1 - dayAt(event.clientX) / last)
  })

  return {
    id: 'garis',
    cincin: '#ffffff',
    jari: 'datar',
    kendali: {
      peran: 'slider',
      nama: english ? 'Slide to read a day' : 'Geser untuk baca hari',
      langkah: Math.max(last, 1),
      terbalik: true,
      titik: (value) => days[Math.round((1 - value) * last)] as Point,
      arti: (value) => read(Math.round((1 - value) * last)),
    },

    stasiun(ukuran) {
      const { istirahat, tahan, kotak } = ukuran
      const box = kotak(chart)
      origin = { x: box.x, y: box.y }
      days = drawn.map(({ x, y }) => ({
        x: box.x + (x / 1000) * box.w,
        y: box.y + (y / 100) * box.h,
      }))
      // The number grows inside the room it needs at the end, so nothing beside it moves.
      const text = total.textContent
      total.textContent = number.format(sums[last] ?? 0)
      total.style.width = ''
      total.style.width = `${total.getBoundingClientRect().width}px`
      total.textContent = text
      label.textContent = read(peak < 0 ? last : peak)
      half = label.offsetWidth / 2
      day = -1
      if (last < 1) {
        days = [{ ...istirahat }, { ...istirahat, x: istirahat.x + 1 }]
        return [
          { ...istirahat, pada: -0.2, lewat: 'jatuh', sendiri: true, istirahat: true },
          { ...istirahat, pada: tahan },
        ]
      }
      return along(ukuran)
    },

    batasi: ({ x }) => {
      const at = clamp(x)
      return { x: at, y: heightAt(at) }
    },
    rel: ({ x }) => {
      const at = clamp(x)
      return { x: at, y: heightAt(at) }
    },
    lepas: () => true,
    sentuh: () => undefined,

    masuk() {
      here = true
    },
    keluar() {
      here = false
      label.style.visibility = 'hidden'
      if (!landed) clear()
    },
    tiap(ball, ukuran) {
      if (last < 1) return
      const end = (days[last] as Point).x
      const story = ball.keadaan === 'mengikuti' || ball.keadaan === 'melompat'
      // Coming back from below it finds the line as it left it.
      if (story && (ball.keadaan === 'mengikuti' || !landed)) finish(ball.x > end - 1.5)
      if (ball.keadaan === 'mengikuti') open = true
      // Whole means all of it: the ball stops a hair before the end.
      draw(whole ? Number.POSITIVE_INFINITY : open ? ball.x : Number.NEGATIVE_INFINITY)
      tell(!story && Math.abs(ball.x - end) > ball.r * 0.4 ? ball : undefined, ukuran)
    },
    mendarat() {
      landed = true
      open = true
      draw(Number.POSITIVE_INFINITY)
      finish(true)
    },
    pergi() {
      landed = false
      if (!here) clear()
    },
  }

  /** The way along the line: a station on every day, and one leap off the highest. */
  function along({ istirahat, tahan }: Ukuran): Stasiun[] {
    const { r } = istirahat
    const step = (days[1] as Point).x - (days[0] as Point).x
    const start = Math.min(Math.ceil((r * 0.95) / step), last)
    // The jump clears its own width, however close the days are.
    const far = peak < start ? -1 : Math.min(peak + Math.max(Math.ceil((r * 2.4) / step), 1), last)
    const effort = (i: number) => {
      const [a, b] = [days[i - 1] as Point, days[i] as Point]
      return Math.hypot(b.x - a.x, b.y - a.y) + HEAVY * Math.max(a.y - b.y, 0)
    }
    const efforts = days.map((_, i) => (i > start ? effort(i) : 0))
    const all = efforts.reduce((sum, value) => sum + value, 0) || 1
    let done = 0
    const stations: Stasiun[] = []
    days.forEach((point, i) => {
      done += (efforts[i] as number) / all
      if (i < start || (far > 0 && i > peak && i < far)) return
      const [a, b] = [days[i - 1] as Point, point]
      stations.push({
        ...point,
        r,
        pada: i === start ? -0.2 : START + (END - START) * done,
        istirahat: i === last,
        ...(i === start && { lewat: 'jatuh', sendiri: true }),
        ...(i > start && i !== far && { lewat: (t: number) => bend(a, b, t) }),
        ...(i === far && { lewat: 'lompat', sendiri: true }),
      })
      if (i === start) stations.push({ ...point, r, pada: START })
    })
    stations.push({ ...(days[last] as Point), r, pada: tahan })
    return stations
  }
}

const bend = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * (1.5 * t * (1 - t) + t ** 3),
  y: a.y + (b.y - a.y) * (3 * t ** 2 - 2 * t ** 3),
})
