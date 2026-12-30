/** The surface: the ball sets the charge limit, and the water cuts the title where the limit is. */
import { BATAS } from '../../../pages/awet/isi'
import { type Diam, Permukaan } from '../../adegan/awet-air'
import { putar } from '../../bola/putar'
import type { Adegan, Bola, Point, Ukuran } from '../../bola/scene'
import { isStill, LAND, type Moving, pull, type Spring } from '../../bola/spring'
import { bunyi } from '../../bunyi'
import { batasAir } from './air'
import { AIR, batasi, butiran, cari, getar, kata, selam } from './alat'
import { tali } from './tali'

/** A float: the water carries it back, and it takes its time to come to rest. */
const APUNG: Spring = { stiffness: 150, damping: 6.5 }

/** The corners and handles of the drawn wave, out of its own path. */
const gambar = (path: string): Diam => {
  const numbers = path.match(/-?[\d.]+/g)?.map(Number) ?? []
  return Array.from({ length: 7 }, (_, i) => [numbers[i * 2] ?? 0, numbers[i * 2 + 1] ?? 0])
}

/** Gives way more and more slowly, up to `most`. */
const karet = (far: number, most: number) => most * (1 - Math.exp(-far / (most * 1.6)))

/** Pulls towards the nearest notch, so that the hand feels each one. */
function takik(percent: number): number {
  const notch = Math.round(percent / BATAS.langkah) * BATAS.langkah
  const off = (percent - notch) / (BATAS.langkah / 2)
  return notch + Math.sign(off) * Math.abs(off) ** 1.9 * (BATAS.langkah / 2)
}

export function mula(): Adegan {
  const ball = document.querySelector('#bola') as HTMLElement
  const section = cari('.awet-mula')
  const stage = cari('.awet-mula > .lantai')
  const water = cari('.awet-air')
  const waves = [...water.querySelectorAll<SVGPathElement>('svg path')]
  const wet = cari('[data-dalam]')
  const words = cari('[data-basah-kata]')
  const cord = tali()
  const limit = batasAir()
  const bubbles = butiran(stage, '', 900)

  /** The wave of the phone and that of the laptop, as they are drawn. */
  const drawn = waves.map((path) => path.getAttribute('d') ?? '')
  let wave = -1
  let surface = new Permukaan()
  let home = { x: 0, y: 0, r: 1 }
  let size = { lebar: 1, tinggi: 1, u: 1 }
  /** Pixels of one percent, and the height of the ball at 50. */
  let per = 1
  let low = 0

  let held = false
  let played = false
  let floating = false
  let shown = limit.nilai
  /** The limit the water was last measured at. */
  let measured = limit.nilai
  /** What the water stands above or below its drawn place, in pixels. */
  const level: Moving = { value: 0, speed: 0 }
  let goal = 0
  let push = { x: 0, speed: 0 }
  let under = false
  let telling: ReturnType<typeof setTimeout> | undefined

  const heightOf = (percent: number) => low - (percent - BATAS.rendah) * per
  const percentAt = (y: number) => BATAS.rendah + (low - y) / per

  function paint(quiet: boolean) {
    const move = Math.abs(level.value) < 0.05 ? 0 : level.value
    water.style.transform = move ? `translate3d(0,${move.toFixed(1)}px,0)` : ''
    words.style.transform = move ? `translate3d(0,${(-move).toFixed(1)}px,0)` : ''
    waves[wave]?.setAttribute('d', quiet ? (drawn[wave] ?? '') : surface.ombak())
    wet.style.clipPath = quiet
      ? ''
      : surface.tepi(14, size.lebar, size.u, size.tinggi + innerHeight)
  }

  const run = putar((dt) => {
    if (push.speed) surface.tarik(push.x, push.speed, dt)
    push.speed = 0
    let moving = surface.langkah(dt)
    pull(level, goal, AIR, dt)
    if (isStill(level, goal, 0.3)) Object.assign(level, { value: goal, speed: 0 })
    else moving = true
    paint(!moving)
    return moving
  })

  /** The ball says the limit instead of showing its arrows, and for a moment after. */
  function tell(on: boolean) {
    clearTimeout(telling)
    if (on) ball.dataset.tarik = ''
    else telling = setTimeout(() => delete ball.dataset.tarik, 700)
  }

  function tick(speed: number) {
    bunyi('takik', Math.max(speed, 300))
    getar(4)
  }

  function letGo() {
    held = false
    limit.pilih(shown)
    tell(false)
  }

  /** Through the surface, either way: it splashes and takes some air along. */
  function through({ x, y, r, vy }: Bola) {
    const now = y > home.y + r * 1.4
    if (now === under) return
    under = now
    if (Math.abs(vy) < 60) return
    surface.tarik(x / size.lebar, batasi(vy / size.u, -900, 900) * 0.5, 0.12)
    if (now) bubbles({ x, y, r: r * 0.8 }, 7, 120)
    run()
  }

  return {
    id: 'awet-mula',
    cincin: '#ffffff',
    kendali: {
      peran: 'slider',
      nama: kata('Tarik batas ngecas', 'Pull the charge limit'),
      titik: () => home,
      arti: () => `${limit.nilai}%`,
      tetap: {
        dari: BATAS.rendah,
        sampai: BATAS.tinggi,
        langkah: BATAS.langkah,
        nilai: () => limit.nilai,
        pilih(percent) {
          if (percent !== limit.nilai) tick(per * BATAS.langkah * 8)
          played = true
          shown = percent
          limit.pilih(percent)
          tell(true)
          tell(false)
        },
      },
    },

    stasiun(ukuran: Ukuran) {
      const { istirahat, lebar, tinggi } = ukuran
      const before = size
      home = istirahat
      const style = getComputedStyle(section)
      const u = istirahat.r / (style.getPropertyValue('--rata').trim() === '582' ? 75 : 39)
      size = { lebar, tinggi, u }
      const step = Number(style.getPropertyValue('--per')) * u
      // The drawing of the water has moved with the limit: it starts from where it was seen.
      const was = low - (measured - BATAS.rendah) * per
      per = step
      low = home.y + (limit.nilai - BATAS.rendah) * per
      const seen = waves.findIndex((path) => getComputedStyle(path).display !== 'none')
      if (seen !== wave) {
        wave = seen
        surface = new Permukaan(gambar(drawn[wave] ?? ''))
      }
      if (before.lebar === lebar && before.tinggi === tinggi) level.value += was - home.y
      else Object.assign(level, { value: 0, speed: 0 })
      measured = limit.nilai
      goal = 0
      paint(false)
      run()
      return [
        { ...istirahat, pada: 0, istirahat: true },
        { ...istirahat, pada: Math.max(selam(ukuran).lepas, 0.03) },
      ]
    },

    keluar() {
      held = false
      played = false
      delete ball.dataset.tarik
    },
    pegang() {
      held = true
      played = true
      floating = false
      tell(true)
    },
    batasi(hand: Point) {
      const { u } = size
      const top = heightOf(BATAS.tinggi)
      const over = Math.max(top - hand.y, hand.y - low)
      const side = batasi(hand.x - home.x, -400 * u, 400 * u)
      const x = home.x + Math.sign(side) * karet(Math.abs(side) * 0.3, (side < 0 ? 30 : 10) * u)
      if (over <= 0) return { x, y: heightOf(takik(percentAt(hand.y))) }
      const y = hand.y < top ? top - karet(over, 46 * u) : low + karet(over, 24 * u)
      return { x, y, sisa: over > 70 * u ? over : 0 }
    },
    lepas() {
      letGo()
      return false
    },
    batal: letGo,
    sentuh() {
      letGo()
      return { vx: 0, vy: 620 * size.u }
    },
    terbang(body, dt) {
      const x = { value: body.x, speed: body.vx }
      const y = { value: body.y, speed: body.vy }
      if (!floating) y.speed = batasi(y.speed, -900 * size.u, 900 * size.u)
      floating = true
      pull(x, home.x, LAND, dt)
      pull(y, home.y, APUNG, dt)
      Object.assign(body, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
      const selesai = isStill(y, home.y, 0.8) && isStill(x, home.x, 0.8)
      if (selesai) {
        floating = false
        played = false
      }
      return { selesai }
    },

    tiap(bola) {
      const top = -cord.halaman()
      const { x, y, r, vx, vy } = bola
      if (held) {
        goal = y - home.y
        const now = batasi(
          Math.round(percentAt(y) / BATAS.langkah) * BATAS.langkah,
          BATAS.rendah,
          BATAS.tinggi,
        )
        if (now !== shown) tick(Math.abs(vy))
        shown = now
        limit.tulis(now)
      } else {
        // It bobs, and the water with it; on its way down it leaves the water as it is.
        goal = played ? (y - home.y) * 0.35 : 0
      }
      const near = Math.abs(y - home.y) < r * 1.4 || held
      push = { x: x / size.lebar, speed: near ? vy / size.u : 0 }
      through(bola)
      cord.ikat({ x, y: y + top, r, vx }, home.x)
      run()
    },
    mendarat() {
      if (held) return
      played = false
      goal = 0
      run()
    },
  }
}
