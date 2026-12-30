/** Scene 9: the ball is the knob of a switch with three stops. */
import gsap from 'gsap'
import type { Adegan, Bola, Point, Ukuran } from '../bola/scene'
import { bunyi } from '../bunyi'

/** How sticky a stop is: 0 not at all, 1 the ball does not leave it at first. */
const STICK = 0.8

export function sakelar(): Adegan {
  const english = document.documentElement.lang === 'en'
  const find = <T extends HTMLElement>(selector: string) =>
    document.querySelector<T>(`.sakelar ${selector}`) as T
  const track = find('[data-jalur]')
  const base = find('[data-alas]')
  const flood = find('[data-banjir]')
  const steps = [...track.querySelectorAll<HTMLElement>('[data-tahap]')].map((step) => ({
    input: step.querySelector('input') as HTMLInputElement,
    name: step.querySelector('h3')?.textContent ?? '',
    words: step.querySelector('.arti') as HTMLElement,
    hole: step.querySelector('.titik') as HTMLElement,
  }))
  type Step = (typeof steps)[number]
  const last = steps.length - 1
  let chosen = steps.findIndex(({ input }) => input.checked)
  let stops: Point[] = []
  let box = { x: 0, y: 0, w: 1, h: 1 }
  let across = true
  /** Dip of the track under a blow, and how far its end is pulled out. */
  const body = { dip: 0, pull: 0 }
  const water = { r: 0 }
  let ball: Point = { x: 0, y: 0 }

  const along = (point: Point) => (across ? point.x : point.y)
  const stop = (i: number) => along(stops[i] as Point)

  function draw() {
    const { dip, pull } = body
    const length = across ? box.w : box.h
    const long = 1 + Math.abs(pull) / length
    const thin = 1 - Math.min((Math.abs(pull) / length) * 0.7, 0.12)
    const move = Math.min(pull, 0)
    const shape = across
      ? `translate(${move}px,${dip}px) scale(${long},${thin})`
      : `translate(${dip * 0.4}px,${move + dip}px) scale(${thin},${long})`
    for (const part of [base, flood]) part.style.transform = shape
  }

  function drawFlood() {
    const at = [ball.x - box.x, ball.y - box.y] as [number, number]
    const long = 1 + Math.abs(body.pull) / (across ? box.w : box.h)
    at[across ? 0 : 1] = ((at[across ? 0 : 1] as number) - Math.min(body.pull, 0)) / long
    const [x, y] = at.map((value) => value.toFixed(1))
    flood.style.clipPath = `circle(${water.r.toFixed(1)}px at ${x}px ${y}px)`
  }

  /** Ember runs out of the knob over the whole track, or back into it. */
  function pour(on: boolean, still = false) {
    const full = Math.hypot(box.w, box.h)
    gsap.to(water, {
      r: on ? full : 0,
      duration: still ? 0 : on ? 0.62 : 0.4,
      ease: on ? 'power2.in' : 'power3.out',
      overwrite: true,
      onUpdate: drawFlood,
      onComplete: drawFlood,
    })
  }

  /** The one click of this scene: the knob passes into another stop. */
  function click(to: number) {
    if (to === chosen) return
    chosen = to
    const step = steps[to] as Step
    step.input.checked = true
    pour(to === last)
    const spring = { duration: 0.7, ease: 'elastic.out(1.1, 0.42)', overwrite: true }
    gsap.fromTo(step.words, { y: -10 }, { y: 0, ...spring })
    gsap.fromTo('.sakelar .judul', { y: -8 }, { y: 0, ...spring })
    bunyi('sakelar')
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12)
  }

  const nearest = (value: number) => {
    const away = steps.map((_, i) => Math.abs(stop(i) - value))
    return away.indexOf(Math.min(...away))
  }

  function follow({ x, y, bebas, keadaan }: Bola) {
    ball = { x, y }
    const at = along(ball)
    const free = bebas || keadaan === 'pulang'
    const over = at > stop(last) ? at - stop(last) : at < stop(0) ? at - stop(0) : 0
    const pull = free ? over : 0
    if (pull !== body.pull) {
      body.pull = pull
      draw()
    }
    if (bebas) click(nearest(at))
  }

  track.addEventListener('change', (event) => {
    const to = steps.findIndex(({ input }) => input === event.target)
    click(to)
  })

  return {
    id: 'sakelar',
    jari: 'tahan',
    kendali: {
      peran: 'slider',
      nama: english ? 'Slide the switch' : 'Geser sakelar',
      titik: (_, { istirahat }) => istirahat,
      arti: () => (steps[chosen] as Step).name,
      tetap: {
        dari: 1,
        sampai: steps.length,
        langkah: 1,
        nilai: () => chosen + 1,
        pilih: (value) => click(value - 1),
      },
    },

    stasiun(ukuran: Ukuran) {
      const { istirahat, tahan, lebar, tinggi, kotak } = ukuran
      across = lebar > tinggi
      stops = steps.map(({ hole }) => {
        const { x, y, w, h } = kotak(hole)
        return { x: x + w / 2, y: y + h / 2 }
      })
      box = kotak(track)
      box.w = base.offsetWidth
      box.h = base.offsetHeight
      ball = { ...istirahat }
      base.style.transformOrigin = '0 0'
      flood.style.transformOrigin = '0 0'
      if (gsap.getTweensOf(water).length === 0) pour(chosen === last, true)
      return [
        { ...istirahat, pada: -0.35, lewat: 'jatuh', sendiri: true, istirahat: true, tiba: hit },
        { ...istirahat, pada: Math.max(tahan, 0) },
      ]
    },

    batasi(hand) {
      const line = stops[0] as Point
      const at = along(hand)
      const place = (value: number) => (across ? { x: value, y: line.y } : { x: line.x, y: value })
      const [low, high] = [stop(0), stop(last)]
      if (at < low || at > high) {
        // Rubber: the further the hand goes, the less the end follows.
        const over = at < low ? low - at : at - high
        const room = (stop(1) - low) * 0.32
        const give = room * (1 - 1 / (1 + (over * 0.6) / room))
        return place(at < low ? low - give : high + give)
      }
      const i = at < stop(1) ? 0 : 1
      const gap = stop(i + 1) - stop(i)
      const t = (at - stop(i)) / gap
      return place(stop(i) + gap * (t - (STICK * Math.sin(2 * Math.PI * t)) / (2 * Math.PI)))
    },

    sentuh() {
      click((chosen + 1) % steps.length)
      return undefined
    },
    // A flick carries it to the stop it was thrown at.
    lepas({ x, y, vx, vy }) {
      click(nearest(along({ x, y }) + along({ x: vx, y: vy }) * 0.12))
      return true
    },
    tiap: follow,
  }

  function hit(speed: number) {
    if (speed === 0) return
    gsap.fromTo(
      body,
      { dip: Math.min(speed / 90, 16) },
      { dip: 0, duration: 0.9, ease: 'elastic.out(1.1, 0.32)', onUpdate: draw, overwrite: true },
    )
  }
}
