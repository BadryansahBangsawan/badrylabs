/** Scenes 0 and 1: the ball leaves the B, waits under the headline and can be thrown around. */
import gsap from 'gsap'
import type { Naskah } from '../bola/engine'
import type { Adegan, Solid, Ukuran } from '../bola/scene'

const find = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(`.beranda ${selector}`) as T

const isPhone = ({ lebar, tinggi, istirahat }: Ukuran) =>
  lebar < tinggi && istirahat.y + istirahat.r < tinggi - 4

/** Resting on the B, on a phone: along its flat top and off its shoulder. */
const SHOULDER = (42 * Math.PI) / 180

function overTheShoulder(ukuran: Ukuran) {
  const { istirahat } = ukuran
  const b = ukuran.kotak(find('[data-b]'))
  const bend = b.x + b.w * 0.6282
  const bow = b.w * 0.26924
  const reach = bow + istirahat.r
  const flat = bend - istirahat.x
  const share = flat / (flat + reach * SHOULDER)
  return (t: number) => {
    if (t < share) return { x: istirahat.x + (flat * t) / share, y: istirahat.y }
    const angle = ((t - share) / (1 - share)) * SHOULDER
    return { x: bend + reach * Math.sin(angle), y: b.y + bow - reach * Math.cos(angle) }
  }
}

export function beranda(hemat: () => boolean): Adegan {
  const label = find('.bola-label') && (document.querySelector('#bola .bola-label') as HTMLElement)
  const eye = find('[data-mata]')
  const look = {
    x: gsap.quickTo(eye, 'x', { duration: 0.45, ease: 'power3' }),
    y: gsap.quickTo(eye, 'y', { duration: 0.45, ease: 'power3' }),
  }
  let socket = { x: 0, y: 0, r: 1 }
  let letters: { element: HTMLElement; busy: boolean }[] = []

  /** The lower dot looks at something, in stage pixels. */
  function lookAt(x: number, y: number) {
    const dx = x - socket.x
    const dy = y - socket.y
    const far = Math.hypot(dx, dy) || 1
    const reach = socket.r * 0.2 * Math.min(far / (socket.r * 2), 1)
    look.x((dx / far) * reach)
    look.y((dy / far) * reach)
  }

  // The stage fills the window while the eye can be seen well, so both share their pixels.
  const follow = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') lookAt(event.clientX, event.clientY)
  }

  /**
   * Letters can only hop as boxes, and as boxes they lose the kerning between them. They become
   * boxes when they are first needed, and each keeps the exact place it had.
   */
  function prepareLetters() {
    if (letters.length > 0) return
    const title = find('h1')
    const elements = [...title.querySelectorAll<HTMLElement>('[data-huruf]')]
    const before = elements.map((element) => element.getBoundingClientRect().left)
    title.classList.add('lepas')
    const after = elements.map((element) => element.getBoundingClientRect().left)
    elements.forEach((element, i) => {
      element.style.left = `${(before[i] as number) - (after[i] as number)}px`
    })
    letters = elements.map((element) => ({ element, busy: false }))
  }

  function hop(letter: (typeof letters)[number], speed: number) {
    if (letter.busy || speed < 160 || hemat()) return
    letter.busy = true
    const height = Math.min(speed / 26, 64)
    gsap
      .timeline({
        onComplete: () => {
          letter.busy = false
        },
      })
      .to(letter.element, {
        y: -height,
        rotation: gsap.utils.random(-9, 9),
        duration: 0.16,
        ease: 'power2.out',
      })
      .to(letter.element, { y: 0, rotation: 0, duration: 0.55, ease: 'bounce.out' })
  }

  return {
    id: 'beranda',
    cincin: '#f4f4f5',

    stasiun(ukuran) {
      const { istirahat, lebar, tahan } = ukuran
      const box = ukuran.kotak(eye.parentElement as HTMLElement)
      socket = { x: box.x + box.w / 2, y: box.y + box.h / 2, r: box.w / 2 }
      const start = { ...istirahat, pada: 0, istirahat: true }
      if (isPhone(ukuran)) {
        const lewat = overTheShoulder(ukuran)
        return [start, { ...istirahat, ...lewat(1), pada: tahan, lewat }]
      }
      return [start, { ...istirahat, x: lebar * 0.6, pada: tahan }]
    },

    rintangan(ukuran) {
      prepareLetters()
      const solids: Solid[] = letters.map((letter) => {
        const { x, y, w, h } = ukuran.kotak(letter.element)
        const kena = (speed: number) => hop(letter, speed)
        return { jenis: 'kotak', x, y: y + h * 0.2, w, h: h * 0.66, kena }
      })
      if (isPhone(ukuran)) {
        const b = ukuran.kotak(find('[data-b]'))
        const bow = b.w * 0.26924
        const bend = b.x + b.w * 0.6282
        solids.push(
          { jenis: 'kotak', x: b.x, y: b.y, w: bend - b.x, h: bow * 2 },
          {
            jenis: 'batang',
            a: { x: bend, y: b.y + bow },
            b: { x: bend + 1, y: b.y + bow },
            tebal: bow * 2,
          },
        )
      }
      return solids
    },

    masuk() {
      addEventListener('pointermove', follow, { passive: true })
    },
    keluar() {
      removeEventListener('pointermove', follow)
      label.style.opacity = '0'
      look.x(0)
      look.y(0)
    },
    tiap(bola, { istirahat, lebar }) {
      if (bola.bebas) lookAt(bola.x, bola.y)
      // The word turns with the ball and is gone when the ball drops over the edge.
      const gone = bola.bebas ? 0 : (bola.x - istirahat.x - lebar * 0.06) / (lebar * 0.2)
      label.style.opacity = Math.min(Math.max(1 - gone, 0), 1).toFixed(2)
    },
  }
}

/** Seconds of each part of the opening, 1.6 together. */
const TREMBLE = 0.2
const FALL = 0.45
const BOUNCE = 0.4
const SMALL = 0.24
const ROLL = 0.31

/** The opening: the ball tips out of the finished B, bounces twice and rolls under the headline. */
export function buka(): Naskah {
  const root = document.documentElement
  const letter = find('[data-b]')
  const hole = find('[data-lubang]').getBoundingClientRect()
  const goal = find('[data-stasiun]').getBoundingClientRect()
  const from = { x: hole.x + hole.width / 2, y: hole.y + hole.height / 2, r: hole.width / 2 }
  const to = { x: goal.x + goal.width / 2, y: goal.y + goal.height / 2, r: goal.width / 2 }

  // It leaves upwards, just enough to clear the rim, or the shoulder it has to land on.
  const top = Math.min(from.y - from.r * 0.16, to.y - to.r * 0.9)
  const up = Math.sqrt(from.y - top)
  const down = Math.sqrt(to.y - top)
  const gravity = ((up + down) / FALL) ** 2
  const high = (gravity * (BOUNCE / 2) ** 2) / 4
  const low = (gravity * (SMALL / 2) ** 2) / 4
  const arc = (t: number, time: number) => 4 * (t / time) * (1 - t / time)

  // Everything the page shows in this pose now belongs to the timeline, not to the class.
  const pose = getComputedStyle(letter).transform
  const shown = document.querySelectorAll('.bar, .beranda-teks > *')
  gsap.set(letter, { transform: pose })
  gsap.set(shown, { opacity: 0, animation: 'none' })
  gsap.set(letter, { animation: 'none' })
  root.classList.remove('buka')

  const show = gsap
    .timeline()
    .to(letter, { rotation: -1, duration: 0.12, ease: 'power2.out' }, TREMBLE)
    .to(letter, { rotation: 0, duration: 0.5, ease: 'elastic.out(1, 0.5)' }, TREMBLE + 0.16)
    .to(letter, { x: 0, y: 0, scale: 1, duration: 0.75, ease: 'power3.inOut' }, TREMBLE + 0.05)
    .fromTo(
      shown,
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.45, stagger: 0.07, ease: 'power2.out' },
      TREMBLE + 0.4,
    )

  let bounces = 0
  const label = document.querySelector('#bola .bola-label') as HTMLElement
  return {
    lama: TREMBLE + FALL + BOUNCE + SMALL + ROLL,
    pada(time) {
      const t = time - TREMBLE
      if (t <= 0) {
        const shake = Math.sin(time * 95) * from.r * 0.045 * (time / TREMBLE)
        return { ...from, x: from.x + shake, turn: 0 }
      }
      const total = FALL + BOUNCE + SMALL + ROLL
      // Fast at first, slower and slower, as a ball that rolls out.
      const across = 1 - (1 - t / total) ** 2.2
      const x = from.x + (to.x - from.x) * across
      const r = from.r + (to.r - from.r) * Math.min(t / FALL, 1)
      let y = to.y
      if (t < FALL) y = top + (Math.sqrt(gravity) * t - up) ** 2
      else if (t < FALL + BOUNCE) y = to.y - high * arc(t - FALL, BOUNCE)
      else if (t < FALL + BOUNCE + SMALL) y = to.y - low * arc(t - FALL - BOUNCE, SMALL)
      const passed = [FALL, FALL + BOUNCE, FALL + BOUNCE + SMALL].filter((at) => t >= at).length
      const benturan = passed > bounces ? ([1900, 1000, 500][bounces] ?? 0) : 0
      bounces = passed
      label.style.opacity = Math.max(across * 3 - 2, 0).toFixed(2)
      return { x, y, r, turn: (x - to.x) / to.r, benturan }
    },
    selesai() {
      show.progress(1)
      gsap.set([letter, ...shown], { clearProps: 'all' })
      label.style.opacity = '1'
    },
  }
}
