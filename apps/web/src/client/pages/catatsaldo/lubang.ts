/** The pit across the page: every transaction of the visit falls in, and all of it can be stirred. */
import gsap from 'gsap'
import { rupiah } from '../../../pages/catatsaldo/baca'
import { berikutnya } from '../../../pages/catatsaldo/data'
import type { Toples } from '../../adegan/toples'
import type { Adegan, Ukuran } from '../../bola/scene'
import { bunyi } from '../../bunyi'
import { ambil, lihat, type Mesin, type Titipan, terima } from './alat'
import { adeganDi, besar, butirBaru, cari, kabari, lang } from './isi'
import { isiLubang, masukKata, tumpukan } from './tumpukan'

/** iOS wants to be asked, and only after a tap. */
type Sensor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

export function lubang(mesin: () => Mesin): Adegan {
  const section = adeganDi('lubang')
  const lantai = section.firstElementChild as HTMLElement
  const add = cari<HTMLButtonElement>(section, '[data-tambah]')
  const tilt = cari<HTMLButtonElement>(section, '[data-miring]')
  const station = cari(section, '[data-stasiun]')

  let ukuran: Ukuran | undefined
  let pit: Toples | undefined
  const bejana = { mulut: 0 }
  let seen = false
  let inside = false
  let asked = false
  /** How far the ball lies from its drawn place. */
  let away = { x: 0, y: 0 }
  let berikut = 0

  async function build() {
    if (!ukuran) return
    const { Toples } = await import('../../adegan/toples')
    // Reading the module and filling the pit are too much for one frame.
    if (!seen) await new Promise((next) => setTimeout(next, 60))
    const { istirahat, lebar, tinggi } = ukuran
    pit?.hapus()
    const phone = lebar < 600
    pit = new Toples(
      Object.assign(bejana, {
        lebar,
        tinggi,
        bola: istirahat,
        isi: isiLubang(section, lebar, tinggi),
        mulut: 0,
        terbanyak: (phone ? 38 : 70) - (mesin().hemat ? 4 : 0),
      }),
    )
    const own = pit
    own.tampak(seen)
    // The first steps of the physics are slow ones: a splash takes them where nobody looks.
    setTimeout(() => {
      if (seen || own !== pit) return
      own.tampak(true)
      own.ciprat(500)
      setTimeout(() => own.tampak(seen && own === pit), 900)
    }, 120)
    adegan.terbang = (bola, dt) => {
      const { benturan, selesai } = own.terbang(bola, dt)
      if (selesai && ukuran) {
        // It stays where it came to lie: that is its resting place now.
        away.x += bola.x - ukuran.istirahat.x
        away.y += bola.y - ukuran.istirahat.y
        station.style.translate = `${away.x}px ${away.y}px`
      }
      return { ...(benturan && { benturan }), selesai, menetap: selesai }
    }
    tuang()
  }

  /** The pile moves, and the ball that lies in it moves with it. */
  function goyang() {
    if (pit?.bebas && !pit.flying && inside) mesin().lepaskan()
  }

  function masuk({ ikon, jumlah }: Titipan, x: number, mulut: number, tap = false) {
    if (!pit || !ukuran) return
    const r = ukuran.istirahat.r * besar(jumlah)
    const element = butirBaru(ikon, r)
    Object.assign(element.style, { left: `${-r}px`, bottom: `${-r}px` })
    tumpukan(section).appendChild(element)
    bejana.mulut = mulut
    pit.tambah(element, x, r, (speed) => {
      bunyi('koin', Math.max(speed, 700))
      if (tap) label(element, jumlah, ikon === 'masuk')
    })
    goyang()
  }

  /** What fell out of the sections above comes in at the top, one after the other. */
  let menuang = false
  function tuang() {
    if (menuang || !seen || !pit || !ukuran) return
    const one = ambil()
    if (!one) return
    menuang = true
    masuk(one, one.x * ukuran.lebar, -0.06 * ukuran.tinggi)
    setTimeout(() => {
      menuang = false
      tuang()
    }, 170)
  }
  terima(tuang)

  function label(element: HTMLElement, jumlah: number, income: boolean) {
    const text = rupiah(jumlah, income)
    kabari(section, masukKata(jumlah, income))
    const tag = document.createElement('span')
    tag.className = 'jumlah'
    tag.textContent = text
    tag.setAttribute('aria-hidden', 'true')
    const place = element.getBoundingClientRect()
    const floor = lantai.getBoundingClientRect()
    const x = place.x + place.width / 2 - floor.width / 2
    const y = place.y - floor.bottom
    tumpukan(section).appendChild(tag)
    gsap.set(tag, { x, y, xPercent: -50, yPercent: -20, left: 0 })
    gsap
      .timeline({ onComplete: () => tag.remove() })
      .from(tag, { scale: 0.4, duration: 0.28, ease: 'back.out(2.4)' })
      .to(tag, { y: y - 26, duration: 0.9, ease: 'power2.out' }, 0)
      .to(tag, { opacity: 0, duration: 0.25 }, 0.95)
  }

  // Physics is large: it comes when the pit is a screen and a half away, and rests out of view.
  new IntersectionObserver(
    (entries) => {
      // A busy page hears "out of view" and "in view" in one go.
      if (asked || !entries.some(({ isIntersecting }) => isIntersecting)) return
      asked = true
      build()
    },
    { rootMargin: '150% 0px' },
  ).observe(section)
  new IntersectionObserver((entries) => {
    seen = entries.at(-1)?.isIntersecting ?? false
    pit?.tampak(seen)
    // Not in the frame in which the pile wakes.
    setTimeout(tuang, 120)
  }).observe(add)

  add.addEventListener('click', ({ detail, clientX }) => {
    if (!pit || !ukuran) return
    const { lebar, tinggi, kotak } = ukuran
    const one = berikutnya[berikut++ % berikutnya.length] as (typeof berikutnya)[0]
    // A key has no place of its own.
    const x = detail === 0 ? lebar * gsap.utils.random(0.2, 0.8) : clientX
    masuk({ ...one, x: 0 }, x, Math.max(kotak(add).y - 0.12 * tinggi, 0), true)
  })
  add.addEventListener('pointermove', ({ clientX, clientY }) => {
    pit?.aduk(clientX, clientY - lantai.getBoundingClientRect().top)
    goyang()
  })

  const lean = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return
    const side = Math.sin((gamma * Math.PI) / 180) * Math.cos((beta * Math.PI) / 180)
    const down = Math.sin((beta * Math.PI) / 180)
    const turn = ((screen.orientation?.angle ?? 0) * Math.PI) / 180
    pit?.miring(
      side * Math.cos(turn) + down * Math.sin(turn),
      down * Math.cos(turn) - side * Math.sin(turn),
    )
    goyang()
  }
  const sensor = window.DeviceOrientationEvent as Sensor | undefined
  if (matchMedia('(pointer: coarse)').matches && sensor) {
    // A tablet without the sensor has the event too, but it never tells an angle.
    const once = ({ beta }: DeviceOrientationEvent) => {
      if (beta === null) return
      removeEventListener('deviceorientation', once)
      tilt.hidden = false
    }
    addEventListener('deviceorientation', once)
    // Where the visitor is asked first, no event comes before the tap.
    if (sensor.requestPermission) tilt.hidden = false
  }
  tilt.addEventListener('click', async () => {
    const on = tilt.getAttribute('aria-pressed') !== 'true'
    if (on && sensor?.requestPermission) {
      const answer = await sensor.requestPermission().catch(() => 'denied')
      if (answer !== 'granted') return
    }
    tilt.setAttribute('aria-pressed', String(on))
    if (on) addEventListener('deviceorientation', lean)
    else {
      removeEventListener('deviceorientation', lean)
      pit?.miring(0, 1)
    }
  })

  const adegan: Adegan = {
    id: 'catatsaldo-lubang',
    bunyi: 'koin',
    cincin: '#ffffff',
    kendali: {
      peran: 'button',
      nama: lang === 'en' ? 'Toss the ball out of the pile' : 'Lempar bola dari tumpukan',
    },

    stasiun(baru) {
      const before = ukuran
      ukuran = baru
      if (before?.lebar !== baru.lebar || before.tinggi !== baru.tinggi) {
        // Another window, another drawing: the pit starts again.
        const { x, y, r } = baru.istirahat
        baru.istirahat = { x: x - away.x, y: y - away.y, r }
        away = { x: 0, y: 0 }
        station.style.translate = ''
        if (asked) build()
      }
      const { istirahat: rest, tinggi } = baru
      const ujung = (tinggi - innerHeight) / tinggi
      return [
        {
          ...rest,
          pada: Math.min(lihat(baru, rest.y + rest.r, 0.12), ujung - 0.02),
          lewat: 'jatuh',
          sendiri: true,
          benturan: { x: 0, y: -1 },
          istirahat: true,
        },
      ]
    },

    sentuh: ({ istirahat: { r } }) => {
      // Still in the air or trembling in the pile: this push starts a new flight.
      pit?.mendarat()
      return { vx: gsap.utils.random(-5, 5) * r, vy: -27 * r }
    },
    pegang: () => {
      pit?.mendarat()
      pit?.lepaskan()
    },
    keluar: () => pit?.tanpaBola(),
    tiap(bola) {
      if (!bola.bebas) pit?.mendarat()
      pit?.bola(bola.x, bola.y)
    },
    mendarat(speed) {
      if (inside) return
      inside = true
      if (speed === 0) return
      pit?.ciprat(Math.max(speed, 500))
      goyang()
    },
    pergi() {
      inside = false
    },
  }
  return adegan
}
