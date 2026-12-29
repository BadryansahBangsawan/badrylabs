/** Scene 10: the ball hits the y and becomes the dot of badry.labs. */
import gsap from 'gsap'
import type { Adegan, Bola, Point, Ukuran } from '../bola/scene'
import { celup } from '../bola/warna'
import { bunyi } from '../bunyi'

export function tutup(): Adegan {
  const english = document.documentElement.lang === 'en'
  const word = document.querySelector('.tutup [data-wordmark]') as HTMLElement
  const letters = [...word.querySelectorAll<SVGElement>('[data-huruf]')]
  const y = word.querySelector('.badry [data-huruf="y"]') as SVGElement
  const middle = letters.indexOf(y)
  const bar = document.querySelector<HTMLElement>('.bar')
  const spot = bar?.querySelector('[data-utuh]')
  const element = document.querySelector('#bola') as HTMLElement
  const contact = document.querySelector('.tutup .kontak') as HTMLElement
  const buttons = [...contact.querySelectorAll<HTMLElement>('.tombol')]
  const labels = labelsAbove(contact)
  let places: ReturnType<Ukuran['kotak']>[] = []
  let fallen = false
  let wide = true
  gsap.set(letters, { transformOrigin: '50% 100%' })

  /** Ember on ember cannot be seen: the ball is white as far as it covers that button. */
  function cross({ x, y, r }: Bola) {
    const covered = places.map((box) =>
      x + r < box.x || x - r > box.x + box.w
        ? 0
        : Math.min(y + r, box.y + box.h) - Math.max(y - r, box.y),
    )
    labels.style.visibility = Math.max(...covered) > 0 ? 'visible' : 'hidden'
    const ember = buttons.findIndex((button) => button.classList.contains('tombol-ember'))
    const box = places[ember]
    if (!box) return
    celup(element, {
      dasar: '',
      warna: '#ffffff',
      share: Math.max(covered[ember] as number, 0) / Math.min(2 * r, box.h),
      dari: y < box.y + box.h / 2 ? '50% 100%' : '50% 0%',
    })
  }

  /** The one hit of this scene: like pins, the nearest letter the most, each a little later. */
  function rock(speed: number, from: number) {
    if (speed === 0) return
    const force = Math.min(Math.max(speed / 1100, 0.6), 1.25)
    letters.forEach((letter, i) => {
      const far = Math.abs(i - from)
      const side = i <= from ? -1 : 1
      const lean = (side * 19 * force) / (1 + far * 0.55)
      gsap
        .timeline({ delay: far * 0.035 })
        .to(letter, { rotation: lean, duration: 0.09, ease: 'power2.out', overwrite: true })
        .to(letter, { rotation: 0, x: 0, y: 0, duration: 1.15, ease: 'elastic.out(1.15, 0.3)' })
    })
  }

  /**
   * Without the dot nothing keeps the two words apart: they fall into the gap and lean. Lengths are
   * in units of the drawing of the word.
   */
  function fall() {
    fallen = true
    letters.forEach((letter, i) => {
      const left = i <= middle
      const far = left ? middle - i : i - middle - 1
      // On a phone the words stand on two lines and only the lower one has the gap.
      const reach = wide ? (left ? 34 : -48) : left ? 0 : -118
      const lean = (left ? 1 : -1) * (wide ? 13 - far * 1.5 : left ? 5 : 9 - far)
      gsap.to(letter, {
        x: reach + (left ? 1 : -1) * far * (wide ? 5 : 2),
        rotation: lean,
        duration: 0.34,
        delay: 0.05 + far * 0.05,
        ease: 'power2.in',
        overwrite: true,
      })
    })
  }

  return {
    id: 'tutup',
    cincin: '#f4f4f5',
    jari: 'tahan',
    kendali: {
      peran: 'button',
      nama: english ? 'Flick the dot out of badry.labs' : 'Jentik titiknya dari badry.labs',
    },

    stasiun(ukuran) {
      const { istirahat, lebar, tinggi, tahan, kotak } = ukuran
      const { r } = istirahat
      places = buttons.map(kotak)
      wide = lebar > tinggi
      const arm = kotak(y)
      const edge = arm.x + arm.w
      const hit = wide
        ? { x: edge + r * 0.72, y: arm.y - r * 0.66 }
        : { x: Math.min(edge - r * 0.2, lebar - r), y: arm.y - r * 0.98 }
      const above = {
        x: lebar * (wide ? 0.74 : 0.62),
        y: arm.y - tinggi * (wide ? 0.24 : 0.11),
      }
      return [
        {
          ...above,
          r,
          pada: -0.16,
          laju: (t) => t * t * (3 - 2 * t),
          lewat: (t, from) => {
            const up = { x: from.x + lebar * 0.12, y: from.y - tinggi * 0.22 }
            const down = { x: above.x + lebar * 0.06, y: above.y - tinggi * 0.4 }
            return curve(from, up, down, above, t)
          },
        },
        { ...above, r, pada: -0.02 },
        {
          ...hit,
          r,
          pada: 0,
          sendiri: true,
          singgah: true,
          tiba: (speed) => rock(speed, middle),
        },
        { ...hit, r, pada: 0.01 },
        {
          ...istirahat,
          pada: 0.02,
          sendiri: true,
          istirahat: true,
          tiba: (speed) => rock(speed * 0.45, middle),
        },
        { ...istirahat, pada: tahan },
      ]
    },

    sentuh: ({ lebar, tinggi }) =>
      lebar > tinggi ? { vx: -520, vy: -1650 } : { vx: 430, vy: -1500 },

    dekat: cross,
    tiap(ball) {
      cross(ball)
      const { bebas, keadaan } = ball
      if (bebas && keadaan === 'dilempar' && !fallen) fall()
    },
    mendarat(speed) {
      if (fallen) rock(Math.max(speed, 700), middle)
      fallen = false
      if (!bar) return
      bar.dataset.pulih = ''
      if (speed > 0 && spot) {
        bunyi('sakelar', 300)
        gsap.fromTo(
          spot,
          { scale: 0, transformOrigin: '50% 50%' },
          { scale: 1, duration: 0.5, ease: 'back.out(3)', overwrite: true },
        )
      }
    },
    pergi() {
      if (bar) delete bar.dataset.pulih
    },
  }
}

/**
 * The words of the buttons once more, on a stage above the ball, so that it never hides them. They
 * are laid out by the same styles, so they lie exactly on the real ones.
 */
function labelsAbove(contact: HTMLElement): HTMLElement {
  const stage = document.createElement('div')
  stage.className = 'panggung lembar lembar-atas tulisan-tombol'
  stage.inert = true
  stage.appendChild(contact.cloneNode(true))
  contact.closest('.adegan')?.appendChild(stage)
  return stage
}

const curve = (a: Point, b: Point, c: Point, d: Point, t: number): Point => {
  const s = 1 - t
  const mix = (i: 'x' | 'y') =>
    s ** 3 * a[i] + 3 * s * s * t * b[i] + 3 * s * t * t * c[i] + t ** 3 * d[i]
  return { x: mix('x'), y: mix('y') }
}
