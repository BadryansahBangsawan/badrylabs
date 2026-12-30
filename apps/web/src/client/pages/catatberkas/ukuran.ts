/**
 * Screen 3: the ball falls on a file of 2.4 MB and presses it flat, down to the chosen size. Lifted
 * by a hand it lets the file rise again, and the number says how big it is at every moment.
 */

import { ASLI, MENJADI, PILIHAN, type Pilihan, tulis } from '../../../pages/catatberkas/ukuran'
import type { Engine } from '../../bola/engine'
import { fly, GRAVITY, type Solid, type World } from '../../bola/physics'
import { putar } from '../../bola/putar'
import type { Adegan, Bola, Point, Ukuran } from '../../bola/scene'
import { isStill, LAND, type Moving, pull, type Spring } from '../../bola/spring'
import { bunyi } from '../../bunyi'
import { saat } from './saat'

/** The file rises like a cushion, and follows the ball closely. */
const RISE: Spring = { stiffness: 120, damping: 13 }
const UP: Point = { x: 0, y: -1 }

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

export function ukuran(engine: () => Engine): Adegan {
  const section = document.querySelector('.catatberkas-ukuran') as HTMLElement
  const find = <T extends Element>(selector: string) => section.querySelector<T>(selector) as T
  const file = find<HTMLElement>('[data-berkas]')
  const count = find<HTMLElement>('[data-hitung]')
  const table = find<HTMLElement>('.cb-meja')
  const place = find<HTMLElement>('[data-stasiun]')
  const news = find<HTMLElement>('[data-kabar]')
  const radios = [...section.querySelectorAll<HTMLInputElement>('input')]
  const { lang } = document.documentElement

  let home = { x: 0, y: 0, r: 1 }
  let floor = 0
  let box = { x: 0, w: 1 }
  let width = 1
  let round = 20
  let tall = 1
  /** Height of the file for each size, and for the chosen one. */
  let flat: Record<Pilihan, number> = { 200: 1, 500: 1, 1000: 1 }

  const height: Moving = { value: 1, speed: 0 }
  let landed = false
  let played = false
  /** In a hand or in the air: nothing holds the file down but the ball itself. */
  let free = false
  /** Height the ball leaves for the file, or none. */
  let room: number | undefined
  let written = ''
  let shape = ''

  const chosen = () =>
    (Number(radios.find(({ checked }) => checked)?.value) || PILIHAN[0]) as Pilihan
  const goal = () => (landed && !free ? flat[chosen()] : tall)

  /** Kilobytes of a file of this height: exact at each size it can end at. */
  function weight(h: number): number {
    const steps: [number, number][] = [
      ...PILIHAN.map((one): [number, number] => [flat[one], MENJADI[one]]),
      [tall, ASLI],
    ]
    let [from, kb] = steps[0] as [number, number]
    if (h <= from + 0.5) return kb
    for (const [to, next] of steps.slice(1)) {
      if (Math.abs(h - to) < 0.5) return next
      if (h < to) return kb + ((next - kb) * (h - from)) / (to - from)
      from = to
      kb = next
    }
    return ASLI
  }

  function paint() {
    const h = clamp(height.value, flat[200] * 0.72, tall)
    const rest = flat[chosen()]
    // Pressed under its own height, it gives way to the sides.
    const wide = h < rest ? 1 + ((rest - h) / rest) * 0.16 : 1
    const now = `${(tall - h).toFixed(1)}|${wide.toFixed(3)}`
    if (now === shape) return
    shape = now
    file.style.clipPath = `inset(${(tall - h).toFixed(1)}px 0 0 0 round ${round.toFixed(1)}px)`
    file.style.transform = wide === 1 ? '' : `scaleX(${wide.toFixed(3)})`
    // The number stands in the middle of a low file and at the foot of a tall one.
    const seen = Math.min(h, flat[1000])
    count.style.height = `${flat[200]}px`
    count.style.transform = `translate3d(0,${((flat[200] - seen) / 2).toFixed(1)}px,0)`
    // The bounce after the landing does not change what the file weighs.
    const done = landed && !free && Math.abs(h - rest) < rest * 0.2
    const text = tulis(done ? MENJADI[chosen()] : weight(h), lang)
    if (text !== written) {
      written = text
      count.textContent = text
    }
  }

  const run = putar((dt) => {
    const to = Math.min(goal(), room ?? tall)
    const spring = landed && !free && room === undefined ? LAND : RISE
    pull(height, to, spring, dt)
    if (room !== undefined && height.value > room) Object.assign(height, { value: room, speed: 0 })
    if (height.value > tall) Object.assign(height, { value: tall, speed: 0 })
    const still = isStill(height, to, 0.3)
    if (still) Object.assign(height, { value: to, speed: 0 })
    paint()
    return !still
  })

  /** What the ball leaves of the file while it is over it: on its way in only when it comes down. */
  function touch({ x, y, r, vy, bebas, keadaan }: Bola) {
    const gap = floor - y - r
    const over = Math.abs(x - home.x) < box.w / 2 + r * 0.25
    const down = keadaan === 'dipegang' || keadaan === 'dilempar' || vy > 0
    const presses = over && gap > flat[200] * 0.7 && down
    const next = presses && gap < tall ? gap : undefined
    if (next === room && bebas === free) return
    room = next
    free = bebas
    run()
  }

  function tell() {
    news.textContent = `${tulis(ASLI, lang)} ${place.dataset.jadi} ${tulis(MENJADI[chosen()], lang)}`
  }

  for (const radio of radios) {
    radio.addEventListener('change', () => {
      played = true
      bunyi('takik', 500)
      tell()
      engine().pindah()
      run()
    })
  }

  // The flight of a thrown ball: it bounces on the table, then leaps back onto the file from above.
  let clock = 0
  let slow = 0
  /** It came down on the file, and not against its side. */
  let pressing = false
  let leap: { from: Point; up: number; time: number } | undefined
  function start() {
    clock = 0
    slow = 0
    pressing = false
    leap = undefined
  }

  const adegan: Adegan = {
    id: 'catatberkas-ukuran',
    cincin: '#0a0a0b',
    jari: 'tahan',
    lompat: true,
    kendali: {
      peran: 'slider',
      nama: place.dataset.kata ?? '',
      titik: () => home,
      arti: () => tulis(MENJADI[chosen()], lang),
      tetap: {
        dari: 1,
        sampai: PILIHAN.length,
        langkah: 1,
        nilai: () => PILIHAN.indexOf(chosen()) + 1,
        pilih(value) {
          const radio = radios[value - 1]
          if (!radio || radio.checked) return
          played = true
          bunyi('takik', 500)
          radio.checked = true
          tell()
          run()
        },
      },
    },

    stasiun(ukuran: Ukuran) {
      const { istirahat, kotak, lebar } = ukuran
      home = istirahat
      width = lebar
      floor = kotak(table).y
      box = { x: file.offsetLeft, w: file.offsetWidth }
      const before = tall
      tall = file.offsetHeight
      const style = getComputedStyle(section)
      const u = tall / Number(style.getPropertyValue('--tinggi-asli'))
      round = Number(style.getPropertyValue('--lengkung')) * u
      const laptop = round / u > 24
      flat = laptop
        ? { 200: 96 * u, 500: 152 * u, 1000: 236 * u }
        : { 200: 62 * u, 500: 92 * u, 1000: 138 * u }
      if (before !== tall) {
        shape = ''
        Object.assign(height, { value: goal(), speed: 0 })
        paint()
      }
      return [
        {
          ...istirahat,
          pada: saat(ukuran, 0.76),
          lewat: 'lompat',
          sendiri: true,
          istirahat: true,
        },
      ]
    },

    pegang: () => {
      played = true
    },
    /** By hand the file can be pressed a little further than it stays, but not through the table. */
    batasi({ x, y }) {
      const over = Math.abs(x - home.x) < box.w / 2 + home.r * 0.25
      const under = over ? flat[chosen()] * 0.86 : 0
      return { x, y: Math.min(y, floor - home.r - under) }
    },
    lepas() {
      start()
      return false
    },
    batal: start,
    sentuh() {
      start()
      played = true
      return { vx: 0, vy: -Math.sqrt(2 * GRAVITY * home.r * 2.1) }
    },
    terbang(bola, dt) {
      clock += dt
      const { r } = bola
      const over = Math.abs(bola.x - home.x) < box.w / 2 + r * 0.25
      if (leap) {
        const { from, up, time } = leap
        const t = Math.min(clock / time, 1)
        const top = from.y - up
        const rise = Math.sqrt((2 * up) / GRAVITY)
        pressing = t * time > rise
        const y = top + (GRAVITY * (t * time - rise) ** 2) / 2
        // It goes up first and then over, so it never cuts through the side of the file.
        const part = clamp((t * time - rise * 0.45) / (time - rise * 0.75), 0, 1)
        const x = from.x + (home.x - from.x) * part * part * (3 - 2 * part)
        bola.vx = (x - bola.x) / dt
        bola.vy = (y - bola.y) / dt
        bola.x = x
        bola.y = t === 1 ? home.y : y
        if (t < 1) return { selesai: false }
        const speed = Math.min(Math.abs(bola.vy), 2400)
        bola.vx = 0
        return { selesai: true, benturan: { speed, normal: UP } }
      }
      const lid = floor - height.value
      if (over && bola.vy >= 0 && bola.y + r * 0.6 < lid + 1) {
        // A ball that is on its way over the edge skids off the file, it is not pulled back.
        const drop = Math.sqrt((2 * Math.max(lid - r - bola.y, 0)) / GRAVITY)
        pressing = Math.abs(bola.x + bola.vx * (drop + 0.2) - home.x) < box.w / 2
      }
      if (pressing) {
        // Down onto the file, and the file gives way until it has the chosen size.
        const x = { value: bola.x, speed: bola.vx }
        pull(x, home.x, LAND, dt)
        Object.assign(bola, { x: x.value, vx: x.speed })
        bola.vy += GRAVITY * dt
        bola.y += bola.vy * dt
        if (bola.y < home.y) return { selesai: false }
        const speed = bola.vy
        bola.y = home.y
        bola.vy = 0
        return { selesai: true, benturan: { speed, normal: UP } }
      }
      const side: Solid = { jenis: 'kotak', x: box.x, y: lid, w: box.w, h: height.value }
      const world: World = { width, height: floor, solids: [side] }
      const benturan = fly(bola, world, dt)
      slow = Math.hypot(bola.vx, bola.vy) < 140 ? slow + dt : 0
      if (slow > 0.12 || clock > 1.5) {
        const peak = Math.min(bola.y, floor - tall - r) - r * 0.4
        const up = bola.y - peak
        clock = 0
        leap = {
          from: { x: bola.x, y: bola.y },
          up,
          time: Math.sqrt((2 * up) / GRAVITY) + Math.sqrt((2 * (home.y - peak)) / GRAVITY),
        }
      }
      return { benturan, selesai: false }
    },

    tiap: touch,
    keluar() {
      room = undefined
      free = false
      run()
    },
    mendarat(speed) {
      landed = true
      room = undefined
      free = false
      if (speed === 0) Object.assign(height, { value: flat[chosen()], speed: 0 })
      else {
        height.value = Math.min(height.value, flat[chosen()])
        height.speed = -Math.min(speed, 2200) * 0.22
        if (played && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(14)
        if (played) tell()
      }
      played = false
      paint()
      run()
    },
    pergi() {
      landed = false
      run()
    },
  }
  return adegan
}
