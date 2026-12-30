/** Scene 3: the ball falls into the jar as one more expense, and the jar can be stirred. */
import gsap from 'gsap'
import type { Adegan, Ukuran } from '../bola/scene'
import { bunyi } from '../bunyi'
import { BOLA, bolaBaru, cari, isiToples, KELUAR, kabari, penulis, rupiah } from './saldo-isi'
import type { Toples } from './toples'

/** iOS wants to be asked, and only after a tap. */
type Sensor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

interface Mesin {
  hemat: boolean
  /** Hands the resting ball to `terbang`. */
  lepaskan(): void
}

export function saldo(mesin: () => Mesin): Adegan {
  const english = document.documentElement.lang === 'en'
  const section = document.querySelector('.saldo') as HTMLElement
  const add = cari<HTMLButtonElement>('[data-tambah]')
  const tilt = cari<HTMLButtonElement>('[data-miring]')
  const mascot = cari<SVGElement>('[data-maskot]')
  const station = cari<HTMLElement>('[data-stasiun]')
  const pupils = mascot.querySelectorAll('[data-pupil]')
  const arms = [
    ['kiri', '40 74', 30],
    ['kanan', '120 74', -30],
  ].map(([side, svgOrigin, rotation]) => ({
    arm: mascot.querySelector(`[data-lengan="${side}"]`),
    svgOrigin,
    rotation: rotation as number,
  }))

  let ukuran: Ukuran | undefined
  let jar: Toples | undefined
  /** The scene is in the window. */
  let seen = false
  let face = { x: 0, y: 0, r: 0 }
  /** The ball counts while it is in the jar, wherever it lies. */
  let inside = false
  let mouth = 0
  let height = 0
  /** How far the ball lies from its drawn place. */
  let away = { x: 0, y: 0 }
  let more = 0
  let lifted = 0

  const write = penulis()
  const shown = { sum: KELUAR - BOLA }
  write(shown.sum)

  function count(seconds: number) {
    const sum = KELUAR + more - (inside ? 0 : BOLA)
    gsap.to(shown, {
      sum,
      duration: seconds,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => write(shown.sum),
    })
    return sum
  }

  function put(now: boolean, seconds: number) {
    if (inside === now) return
    inside = now
    count(seconds)
  }

  /** Every impact in the jar comes through here, with its speed in pixels a second. */
  function impact(speed: number) {
    if (speed < 260) return
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(speed > 1100 ? 12 : 6)
    const now = performance.now()
    if (now - lifted < 260) return
    lifted = now
    for (const { arm, svgOrigin, rotation } of arms) {
      gsap
        .timeline({ defaults: { svgOrigin, overwrite: true } })
        .to(arm, { rotation, duration: 0.13, ease: 'power2.out' })
        .to(arm, { rotation: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)' }, '+=0.28')
    }
  }

  function lookAt(x: number, y: number) {
    if (face.r === 0) return
    const dx = x - face.x
    const dy = y - face.y
    const far = Math.hypot(dx, dy) || 1
    const reach = Math.min(far / face.r, 1)
    const move = `translate(${((dx / far) * 5 * reach).toFixed(2)}px,${((dy / far) * 5.4 * reach).toFixed(2)}px)`
    for (const pupil of pupils) (pupil as SVGElement).style.transform = move
  }

  async function build() {
    if (!ukuran) return
    const { Toples } = await import('./toples')
    const { istirahat, lebar, tinggi } = ukuran
    jar?.hapus()
    const phone = lebar < tinggi && lebar < 600
    jar = new Toples({
      lebar,
      tinggi,
      bola: istirahat,
      isi: isiToples(lebar, tinggi),
      mulut: mouth,
      terbanyak: (phone ? 38 : 70) - (mesin().hemat ? 8 : 0),
    })
    // It may have been passed by while the physics was on its way.
    jar.tampak(seen)
    const own = jar
    adegan.terbang = (bola, dt) => {
      const { benturan, selesai } = own.terbang(bola, dt)
      if (benturan) {
        impact(benturan.speed)
        if (bola.y > mouth) put(true, 0.7)
      }
      if (selesai && ukuran) {
        // It stays where it came to lie: that is its resting place now.
        away.x += bola.x - ukuran.istirahat.x
        away.y += bola.y - ukuran.istirahat.y
        station.style.translate = `${away.x}px ${away.y}px`
      }
      return { benturan, selesai, menetap: selesai }
    }
  }

  /** The pile moves, and the ball that lies in it moves with it. */
  function disturb() {
    if (jar?.bebas && !jar.flying && inside) mesin().lepaskan()
  }

  // Physics is large: it comes when the jar is a screen and a half away, and rests out of view.
  let asked = false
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
    jar?.tampak(seen)
  }).observe(section)

  add.addEventListener('click', (event) => {
    if (!jar || !ukuran) return
    const { istirahat, lebar } = ukuran
    const { element, r, jumlah } = bolaBaru(istirahat.r)
    // A key has no place of its own.
    const x = event.detail === 0 ? lebar * gsap.utils.random(0.15, 0.6) : event.clientX
    element.animate(
      { clipPath: ['circle(0%)', 'circle(50%)'] },
      { duration: 160, easing: 'ease-out' },
    )
    jar.tambah(element, x, r, (speed) => {
      more += jumlah
      kabari(count(0.5))
      impact(Math.max(speed, 700))
      bunyi('koin', Math.max(speed, 700))
      const tag = document.createElement('span')
      tag.className = 'jumlah'
      tag.textContent = `+${rupiah(jumlah)}`
      element.insertAdjacentElement('afterend', tag)
      const place = element.getBoundingClientRect()
      const from = section.getBoundingClientRect()
      const left = place.x + place.width / 2 - from.width / 2
      const top = place.y - (section.firstElementChild as Element).getBoundingClientRect().bottom
      gsap.set(tag, { x: left, y: top, xPercent: -50, yPercent: -100 })
      gsap
        .timeline({ onComplete: () => tag.remove() })
        .from(tag, { scale: 0.4, duration: 0.28, ease: 'back.out(2.4)' })
        .to(tag, { y: top - r * 0.5, duration: 0.9, ease: 'power2.out' }, 0)
        .to(tag, { opacity: 0, duration: 0.25 }, 0.85)
    })
    disturb()
  })

  // The stage fills the window while it can be stirred, so both share their pixels.
  add.addEventListener('pointermove', ({ clientX, clientY }) => {
    const { top } = (section.firstElementChild as Element).getBoundingClientRect()
    jar?.aduk(clientX, clientY - top)
    disturb()
  })

  const lean = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return
    const side = Math.sin((gamma * Math.PI) / 180) * Math.cos((beta * Math.PI) / 180)
    const down = Math.sin((beta * Math.PI) / 180)
    const turn = ((screen.orientation?.angle ?? 0) * Math.PI) / 180
    jar?.miring(
      side * Math.cos(turn) + down * Math.sin(turn),
      down * Math.cos(turn) - side * Math.sin(turn),
    )
    disturb()
  }
  const sensor = window.DeviceOrientationEvent as Sensor | undefined
  const hand = matchMedia('(pointer: coarse)').matches
  if (hand && sensor) {
    // A tablet without the sensor has the event too, but it never tells an angle.
    const once = ({ beta }: DeviceOrientationEvent) => {
      if (beta === null) return
      removeEventListener('deviceorientation', once)
      tilt.hidden = false
    }
    addEventListener('deviceorientation', once)
    // Where the visitor is asked first, no event comes before the tap. Safari cannot tell; it asks.
    if (sensor.requestPermission) {
      navigator.permissions
        .query({ name: 'accelerometer' as PermissionName })
        .then(
          ({ state }) => state,
          () => 'prompt',
        )
        .then((state) => {
          if (state === 'prompt') tilt.hidden = false
        })
    }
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
      jar?.miring(0, 1)
    }
  })

  const adegan: Adegan = {
    id: 'saldo',
    bunyi: 'koin',
    cincin: '#ffffff',
    kendali: {
      peran: 'button',
      nama: english ? 'Toss the ball out of the jar' : 'Lempar bola dari toples',
    },

    stasiun(baru) {
      const before = ukuran
      ukuran = baru
      if (before?.lebar !== baru.lebar || before.tinggi !== baru.tinggi) {
        // Another window, another drawing: the jar starts again.
        const { x, y, r } = baru.istirahat
        baru.istirahat = { x: x - away.x, y: y - away.y, r }
        away = { x: 0, y: 0 }
        station.style.translate = ''
        if (asked) build()
      }
      mouth = baru.kotak(cari('[data-toples]')).y
      const box = baru.kotak(mascot)
      face = { x: box.x + box.w / 2, y: box.y + box.h * 0.45, r: box.w * 1.4 }
      const { istirahat, tahan } = baru
      return [
        // It comes along with the page, hangs over the jar for a moment and falls in.
        { ...istirahat, y: baru.tinggi * 0.34, pada: 0, lewat: 'ikut' },
        {
          ...istirahat,
          y: istirahat.y + istirahat.r * 0.18,
          pada: tahan * 0.42,
          lewat: 'jatuh',
          benturan: { x: 0, y: -1 },
        },
        { ...istirahat, pada: tahan * 0.55, istirahat: true },
        { ...istirahat, pada: tahan },
      ]
    },

    sentuh: ({ istirahat: { r } }) => {
      // Still in the air or trembling in the pile: this push starts a new flight.
      jar?.mendarat()
      return { vx: gsap.utils.random(-5, 5) * r, vy: -27 * r }
    },
    pegang: () => {
      jar?.mendarat()
      jar?.lepaskan()
    },
    keluar: () => jar?.tanpaBola(),

    tiap(bola) {
      if (!bola.bebas) jar?.mendarat()
      jar?.bola(bola.x, bola.y)
      height = bola.y
      if (bola.bebas && bola.y + bola.r < mouth) put(false, 0.35)
      lookAt(bola.x, bola.y)
    },

    mendarat(speed) {
      if (inside) return
      put(true, speed > 0 ? 0.7 : 0)
      if (speed === 0) return
      jar?.ciprat(Math.max(speed, 500))
      impact(Math.max(speed, 700))
      disturb()
    },
    pergi() {
      // Sinking deeper into the pile is not leaving it.
      if (!jar?.flying || height < mouth) put(false, 0.35)
    },
  }
  return adegan
}
