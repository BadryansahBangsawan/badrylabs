/**
 * /pairdraw: the ball is the corner of a frame, the dot of a file name, the send button and the end
 * of a curve. Each section has its scene here; what they draw is in the files beside this one, which
 * the page without motion uses too.
 */
import { kata } from '../../../pages/pairdraw/kata'
import type { Engine } from '../../bola/engine'
import type { Buat } from '../../bola/pasang'
import { GRAVITY } from '../../bola/physics'
import { putar } from '../../bola/putar'
import type { Adegan, Body, Bola, Point, Solid, Terbang, Ukuran } from '../../bola/scene'
import { FOLLOW, isStill, LAND, type Moving, pull, type Spring } from '../../bola/spring'
import { celup, warnaBola } from '../../bola/warna'
import { bunyi } from '../../bunyi'
import { Agen } from './agen'
import { Berkas } from './berkas'
import { Bingkai, kanvas } from './bingkai'
import { Kursor } from './kursor'
import { Ujung } from './ujung'

const PUTIH = '#ffffff'
const INK = '#0a0a0b'
const AGEN: Spring = { stiffness: 300, damping: 26 }

const cari = (id: string) => document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
const bola = () => document.querySelector('#bola') as HTMLElement

/** The ball is the control now; the button it rests on is only for a page without it. */
function sembunyi(section: HTMLElement) {
  const button = section.querySelector<HTMLElement>('button[data-stasiun]')
  if (!button) return
  button.tabIndex = -1
  button.setAttribute('aria-hidden', 'true')
}

/**
 * Where the page is ember, the ball is white, so that it can always be seen: on the first screen
 * around the window, and in the whole last section. It changes from the side it comes in with.
 */
class Warna {
  private readonly tops = new Map<string, number>()
  private jendela = { x: 0, y: 0 }
  private kaki = 0
  private akhir = 0

  ukur() {
    for (const section of document.querySelectorAll<HTMLElement>('[data-adegan]')) {
      this.tops.set(section.dataset.adegan ?? '', section.offsetTop)
    }
    const first = cari('pairdraw-mula')
    const stage = first.getBoundingClientRect()
    const box = first.querySelector('[data-jendela]')?.getBoundingClientRect()
    this.jendela = { x: (box?.x ?? 0) - stage.x, y: (box?.y ?? 0) - stage.y }
    this.kaki = first.offsetHeight
    this.akhir = this.tops.get('pairdraw-akhir') ?? Number.POSITIVE_INFINITY
  }

  cat(id: string, { x, y: inScene, r }: Bola) {
    const y = inScene + (this.tops.get(id) ?? 0)
    const part = (far: number) => Math.min(Math.max((far + r) / (2 * r), 0), 1)
    const down = part(y - this.akhir)
    const left = part(this.jendela.x - x)
    const up = part(this.jendela.y - y)
    const first = Math.min(Math.max(left, up), part(this.kaki - y))
    const [share, dari] = down > 0 ? [down, '50% 100%'] : [first, left > up ? '0% 50%' : '50% 0%']
    celup(bola(), { dasar: '', warna: PUTIH, share, dari })
  }
}
const warna = new Warna()

/**
 * The ball sets off by itself when its new place has come into the window, and not before the scene
 * fills a good part of it: on a phone two scenes are often in the window together.
 */
const datang = ({ istirahat, tinggi }: Ukuran) => ({
  ...istirahat,
  pada: Math.max(istirahat.y + istirahat.r * 1.4 - innerHeight, -0.42 * innerHeight) / tinggi,
  lewat: 'lompat' as const,
  sendiri: true,
  benturan: { x: 0, y: -1 },
  istirahat: true,
})

/** A hop on the spot, for a ball that is pressed or answers a button beside it. */
class Lompatan {
  private home: Point = { x: 0, y: 0 }
  private speed = 0
  aktif = false

  ukur({ istirahat }: Ukuran) {
    this.home = istirahat
    this.speed = Math.sqrt(2 * GRAVITY * Math.max(istirahat.r * 1.1, 34))
  }

  mulai() {
    this.aktif = true
    return { vx: 0, vy: -this.speed }
  }

  /** The same from outside, while the ball rests here. */
  sendiri(engine: Engine) {
    if (engine.state !== 'mengikuti') return
    this.aktif = true
    engine.lepaskan()
    this.loncat = true
  }
  private loncat = false

  readonly terbang = (body: Body, dt: number): Terbang => {
    if (this.loncat) {
      this.loncat = false
      body.vy = -this.speed
    }
    const { x, y } = this.home
    body.vy += GRAVITY * dt
    body.y += body.vy * dt
    body.x += (x - body.x) * (1 - Math.exp(-14 * dt))
    if (body.y < y || body.vy < 0) return { selesai: false }
    const speed = body.vy
    body.y = y
    body.vy = speed > 420 ? -speed * 0.34 : 0
    const selesai = body.vy === 0
    if (selesai) this.aktif = false
    return { selesai, benturan: { speed, normal: { x: 0, y: -1 } } }
  }
}

const kanvasPertama: Buat = () => {
  const section = cari('pairdraw-mula')
  sembunyi(section)
  const agen = new Kursor(section, 'agen', AGEN)
  const kamu = new Kursor(section, 'kamu', FOLLOW, true)
  const bingkai = new Bingkai(section, agen)
  let home: Point = { x: 0, y: 0 }
  let reach: Point = { x: 1, y: 1 }
  let greeting: ReturnType<typeof setTimeout> | undefined
  let greeted = false
  let filling: ReturnType<typeof setTimeout> | undefined
  /** The ball is out of its place by the visitor's hand or keys. */
  let pulled = false

  const touched = () => {
    clearTimeout(greeting)
    greeted = true
  }
  kanvas(section, bingkai, touched)

  const point = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return
    const { x, y } = section.getBoundingClientRect()
    kamu.ke({ x: event.clientX - x + 9, y: event.clientY - y + 11 })
  }
  section.addEventListener('pointermove', point, { passive: true })
  section.addEventListener('pointerleave', ({ relatedTarget }) => {
    // The ball lies over the scene, not in it.
    if (!bola().contains(relatedTarget as Node | null)) kamu.pulang()
  })

  const corner = (nilai: number) => ({ x: home.x - reach.x * nilai, y: home.y - reach.y * nilai })

  return {
    id: 'pairdraw-mula',
    cincin: PUTIH,
    get warna() {
      return warnaBola()
    },
    kendali: {
      peran: 'slider',
      nama: kata().tarik,
      titik(nilai) {
        touched()
        pulled = nilai > 0
        clearTimeout(filling)
        if (pulled) filling = setTimeout(() => bingkai.isi(), 520)
        else bingkai.hapus()
        return corner(nilai)
      },
      arti: () => (bingkai.ada ? `${kata().bingkai} ${bingkai.ukuran}` : kata().belumAda),
    },
    stasiun(ukuran) {
      const { istirahat, lebar, tinggi } = ukuran
      warna.ukur()
      agen.ukur()
      kamu.ukur()
      home = istirahat
      bingkai.ukur(ukuran.kotak(section.querySelector('[data-jendela]') as Element), lebar, tinggi)
      reach = bingkai.jangkau(home)
      return [{ ...istirahat, pada: 0, istirahat: true }]
    },
    masuk: () => bola().addEventListener('pointermove', point, { passive: true }),
    keluar() {
      bola().removeEventListener('pointermove', point)
      clearTimeout(greeting)
      clearTimeout(filling)
      pulled = false
      bingkai.hapus()
    },
    pegang() {
      touched()
      clearTimeout(filling)
      pulled = true
    },
    lepas() {
      pulled = false
      bingkai.isi()
      return false
    },
    batal() {
      pulled = false
      bingkai.hapus()
    },
    sentuh() {
      touched()
      pulled = false
      bingkai.tarik(home, corner(0.6))
      bingkai.isi()
      return { vx: 260, vy: -760 }
    },
    tiap(at) {
      warna.cat('pairdraw-mula', at)
      const held = at.keadaan === 'dipegang' || at.keadaan === 'terpasang'
      if (pulled && held && Math.hypot(at.x - home.x, at.y - home.y) > at.r) bingkai.tarik(home, at)
    },
    dekat: (at) => warna.cat('pairdraw-mula', at),
    mendarat() {
      if (greeted) return
      greeting = setTimeout(() => {
        touched()
        bingkai.contoh()
      }, 900)
    },
    pergi: () => clearTimeout(greeting),
  }
}

const namaBerkas: Buat = (engine) => {
  const section = cari('pairdraw-berkas')
  const berkas = new Berkas(section, () => !engine().hemat)
  const lompatan = new Lompatan()
  let here = false

  const pilih = (nilai: number) => {
    berkas.pilih(nilai)
    bunyi('takik')
  }
  berkas.dengar((nilai) => {
    pilih(nilai)
    if (!here) return
    lompatan.sendiri(engine())
    engine().pindah()
  })

  const kena = (letter: HTMLElement) => (speed: number) => {
    if (speed < 160 || engine().hemat || letter.getAnimations().length > 0) return
    const high = Math.min(speed / 26, 60)
    letter.animate(
      {
        transform: ['none', `translateY(${-high}px) rotate(${speed % 2 > 1 ? 6 : -6}deg)`, 'none'],
      },
      { duration: 420, easing: 'cubic-bezier(0.3, 0, 0.4, 1)' },
    )
  }

  return {
    id: 'pairdraw-berkas',
    cincin: INK,
    jari: 'tahan',
    get warna() {
      return warnaBola()
    },
    kendali: {
      peran: 'slider',
      nama: kata().format,
      titik: (_, { istirahat }) => istirahat,
      arti: () => berkas.arti(),
      tetap: {
        dari: 0,
        sampai: 7,
        langkah: 1,
        nilai: () => berkas.nilai,
        pilih(nilai) {
          if (nilai === berkas.nilai) return
          pilih(nilai)
          lompatan.sendiri(engine())
        },
      },
    },
    stasiun(ukuran) {
      lompatan.ukur(ukuran)
      return [datang(ukuran)]
    },
    rintangan: (ukuran): Solid[] =>
      berkas.huruf.map((letter) => {
        const { x, y, w, h } = ukuran.kotak(letter)
        return {
          jenis: 'kotak',
          x: x + w * 0.1,
          y: y + h * 0.34,
          w: w * 0.8,
          h: h * 0.5,
          kena: kena(letter),
        }
      }),
    get terbang() {
      return lompatan.aktif ? lompatan.terbang : undefined
    },
    masuk() {
      here = true
    },
    keluar() {
      here = false
      lompatan.aktif = false
    },
    pegang() {
      lompatan.aktif = false
    },
    // Knocked off its place: up, over the letters and away.
    sentuh: () => ({ vx: 620, vy: -1500 }),
    tiap: (at) => warna.cat('pairdraw-berkas', at),
    dekat: (at) => warna.cat('pairdraw-berkas', at),
    mendarat: () => section.removeAttribute('data-copot'),
    pergi: () => section.setAttribute('data-copot', ''),
  }
}

const perintah: Buat = (engine) => {
  const section = cari('pairdraw-agen')
  sembunyi(section)
  const kursor: [Kursor, Kursor] = [
    new Kursor(section, 'claude', AGEN),
    new Kursor(section, 'codex', AGEN),
  ]
  const agen = new Agen(section, kursor)
  const lompatan = new Lompatan()
  let here = false
  const nama = () => `${kata().kirim}: ${agen.perintah}`

  agen.dengar(
    () => {
      agen.gambar()
      if (here) lompatan.sendiri(engine())
    },
    () => {
      if (here) bola().setAttribute('aria-label', nama())
    },
  )

  return {
    id: 'pairdraw-agen',
    cincin: INK,
    jari: 'tahan',
    get warna() {
      return warnaBola()
    },
    kendali: {
      peran: 'button',
      get nama() {
        return nama()
      },
    },
    stasiun(ukuran) {
      for (const one of kursor) one.ukur()
      lompatan.ukur(ukuran)
      return [datang(ukuran)]
    },
    get terbang() {
      return lompatan.aktif ? lompatan.terbang : undefined
    },
    masuk() {
      here = true
    },
    keluar() {
      here = false
      lompatan.aktif = false
    },
    pegang() {
      lompatan.aktif = false
    },
    sentuh() {
      agen.gambar()
      return lompatan.mulai()
    },
    tiap: (at) => warna.cat('pairdraw-agen', at),
    dekat: (at) => warna.cat('pairdraw-agen', at),
    // The first time, and whenever it comes back from a throw, the ball itself sends the line.
    mendarat(speed) {
      if (speed > 0) agen.gambar()
      else agen.tampil()
    },
    pergi: () => agen.kosongkan(),
  }
}

const ujungKurva: Buat = (engine) => {
  const section = cari('pairdraw-akhir')
  sembunyi(section)
  const ujung = new Ujung(section)
  let home: Point = { x: 0, y: 0 }
  let radius = 1
  /** The end of the curve holds the ball. Without it the curve hangs. */
  let holds = false
  /** The visitor moves the ball, not the page. */
  let played = false
  /** The ball has just come down on the curve. */
  let weight = 0
  const x: Moving = { value: 0, speed: 0 }
  const y: Moving = { value: 0, speed: 0 }

  const hang = (): Point => {
    const { bola: rest, tinggi } = ujung.bidang
    return { x: rest.x - tinggi * 0.14, y: rest.y + tinggi * 0.4 }
  }
  const units = (at: Point): Point => ({
    x: ujung.bidang.bola.x + (at.x - home.x) / ujung.skala,
    y: ujung.bidang.bola.y + (at.y - home.y) / ujung.skala,
  })
  const pixels = (at: Point): Point => ({
    x: home.x + (at.x - ujung.bidang.bola.x) * ujung.skala,
    y: home.y + (at.y - ujung.bidang.bola.y) * ujung.skala,
  })

  function put(at: Point) {
    Object.assign(x, { value: at.x, speed: 0 })
    Object.assign(y, { value: at.y, speed: 0 })
    ujung.gambar(at)
  }
  const sway = putar((dt) => {
    if (holds) return false
    const goal = hang()
    pull(x, goal.x, LAND, dt)
    pull(y, goal.y, LAND, dt)
    ujung.gambar({ x: x.value, y: y.value })
    return !isStill(x, goal.x, 0.3) || !isStill(y, goal.y, 0.3)
  })

  function play(on: boolean) {
    if (played === on) return
    played = on
    ujung.tarik(on)
  }

  return {
    id: 'pairdraw-akhir',
    cincin: INK,
    jari: 'tahan',
    get warna() {
      return warnaBola()
    },
    kendali: {
      peran: 'slider',
      nama: kata().ujung,
      titik(nilai) {
        if (nilai > 0) play(true)
        return pixels(ujung.denganTombol(nilai))
      },
      arti: (nilai) => ujung.arti(ujung.denganTombol(nilai)),
    },
    stasiun(ukuran) {
      ujung.ukur()
      home = ukuran.istirahat
      radius = ukuran.istirahat.r
      put(holds ? ujung.bidang.bola : hang())
      return [
        {
          ...datang(ukuran),
          tiba(speed) {
            weight = speed
          },
        },
      ]
    },
    keluar: () => play(false),
    pegang: () => play(true),
    batal: () => play(false),
    sentuh() {
      play(true)
      return { vx: -radius * 9, vy: radius * 16 }
    },
    terbang(body, dt) {
      if (weight > 0) {
        // It lands with its weight: the curve gives way and springs back with it.
        body.vy = Math.min(weight * 0.6, radius * 9)
        weight = 0
      }
      const at = { x: { value: body.x, speed: body.vx }, y: { value: body.y, speed: body.vy } }
      pull(at.x, home.x, LAND, dt)
      pull(at.y, home.y, LAND, dt)
      Object.assign(body, {
        x: at.x.value,
        vx: at.x.speed,
        y: at.y.value,
        vy: at.y.speed,
      })
      const far = Math.hypot(body.x - home.x, body.y - home.y)
      const selesai = far < 1 && Math.hypot(body.vx, body.vy) < 24
      if (selesai) play(false)
      return { selesai }
    },
    dekat: (at) => warna.cat('pairdraw-akhir', at),
    tiap(at) {
      warna.cat('pairdraw-akhir', at)
      const near = Math.hypot(at.x - home.x, at.y - home.y) < at.r * 0.5
      if (near && !played) holds = true
      if (holds || played) put(units(at))
      if (weight > 0 && at.keadaan === 'mengikuti') queueMicrotask(() => engine().lepaskan())
    },
    mendarat(speed) {
      holds = true
      if (speed === 0) put(ujung.bidang.bola)
    },
    pergi() {
      if (played || !holds) return
      holds = false
      sway()
    },
  } satisfies Adegan
}

export const adegan: Record<string, Buat> = {
  'pairdraw-mula': kanvasPertama,
  'pairdraw-berkas': namaBerkas,
  'pairdraw-agen': perintah,
  'pairdraw-akhir': ujungKurva,
}
