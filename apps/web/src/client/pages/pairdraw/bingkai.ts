/** The frame on the canvas of the first screen: the visitor pulls it open, the agent fills it. */
import { kata } from '../../../pages/pairdraw/kata'
import type { Point } from '../../bola/scene'
import { type Kursor, Naskah } from './kursor'

/** The window in the picture: its width in points, and the zoom its canvas shows. */
const LEBAR = 1280
const ZOOM = 0.35
/** Two of the screens in the picture, as shares of the window: the empty one, and the third. */
const KOSONG = { x: 0.6031, y: 0.2478, w: 0.1066, h: 0.3683 }
const KETIGA = { ...KOSONG, x: 0.3575 }

interface Kotak {
  x: number
  y: number
  w: number
  h: number
}

const cukup = ({ w, h }: Kotak) => w > 24 && h > 24

export class Bingkai {
  ukuran = ''
  private readonly frame: HTMLElement
  private readonly label: HTMLElement
  private readonly parts: HTMLElement[]
  private readonly news: HTMLElement
  private readonly naskah = new Naskah()
  /** The part of the window that can be seen, in pixels of the stage. */
  private room: Kotak = { x: 0, y: 0, w: 1, h: 1 }
  private window: Kotak = { x: 0, y: 0, w: 1, h: 1 }
  private box: Kotak = { x: 0, y: 0, w: 0, h: 0 }

  /** Without a cursor the agent does its work at once. */
  constructor(
    section: HTMLElement,
    private readonly agen?: Kursor,
  ) {
    const find = <T extends HTMLElement>(selector: string) => section.querySelector(selector) as T
    this.frame = find('[data-bingkai]')
    this.label = find('[data-ukuran]')
    this.news = find('[data-kabar]')
    this.parts = [...this.frame.querySelectorAll<HTMLElement>('i, b')]
  }

  ukur(window: Kotak, lebar: number, tinggi: number) {
    this.window = window
    const { x, y } = window
    this.room = {
      x,
      y,
      w: Math.min(x + window.w, lebar) - x,
      h: Math.min(y + window.h, tinggi) - y,
    }
  }

  /** How far a frame from here can reach to the upper left. */
  jangkau({ x, y }: Point): Point {
    return { x: (x - this.room.x) * 0.5, y: (y - this.room.y) * 0.78 }
  }

  /** The frame between two corners, as far as the canvas goes. */
  private antara(a: Point, b: Point): Kotak {
    const { room } = this
    const inside = ({ x, y }: Point) => ({
      x: Math.min(Math.max(x, room.x), room.x + room.w),
      y: Math.min(Math.max(y, room.y), room.y + room.h),
    })
    const [from, to] = [inside(a), inside(b)]
    return {
      x: Math.min(from.x, to.x),
      y: Math.min(from.y, to.y),
      w: Math.abs(from.x - to.x),
      h: Math.abs(from.y - to.y),
    }
  }

  /** Shows an open frame between two corners. */
  tarik(a: Point, b: Point) {
    this.naskah.henti()
    this.show(this.antara(a, b))
    delete this.frame.dataset.isi
    this.agen?.pulang()
  }

  /** A frame from a tap: it opens away from the nearest edges. */
  ketuk(at: Point) {
    const { room } = this
    const w = this.window.w * 0.13
    const h = w * 1.35
    const left = at.x + w > room.x + room.w
    const up = at.y + h > room.y + room.h
    this.tarik(at, { x: at.x + (left ? -w : w), y: at.y + (up ? -h : h) })
    this.isi()
  }

  /** The agent fills a screen of the picture by itself. */
  contoh() {
    const { window, room } = this
    const spot = window.x + (KOSONG.x + KOSONG.w) * window.w < room.x + room.w ? KOSONG : KETIGA
    this.show({
      x: window.x + spot.x * window.w,
      y: window.y + spot.y * window.h,
      w: spot.w * window.w,
      h: spot.h * window.h,
    })
    this.isi()
  }

  /** True if there is a frame large enough to put something in. */
  get ada() {
    return !this.frame.hidden && cukup(this.box)
  }

  /** The size in words: of the frame there is, or of the one the ball is on its way to open. */
  arti(menuju?: [Point, Point]) {
    const t = kata()
    if (menuju) {
      const box = this.antara(...menuju)
      return cukup(box) ? `${t.bingkai} ${this.poin(box)}` : t.belumAda
    }
    return this.ada ? `${t.bingkai} ${this.ukuran}` : t.belumAda
  }

  /** The agent comes and fills the frame, part after part. */
  isi() {
    if (!this.ada) return this.hapus()
    const { frame, parts, agen, box } = this
    const fill = () => {
      frame.dataset.isi = ''
    }
    const done = () => {
      this.news.textContent = `${kata().terisi}, ${this.ukuran}`
    }
    if (!agen) {
      fill()
      frame.animate({ opacity: [0, 1] }, { duration: 120 })
      return done()
    }
    agen.ke({ x: box.x + box.w * 0.2, y: box.y + 8 })
    this.naskah.main([
      [
        260,
        () => {
          fill()
          parts.forEach((part, i) => {
            part.animate(
              { transform: ['scaleX(0)', 'scaleX(1.06)', 'scaleX(1)'] },
              { duration: 300, delay: i * 130, easing: 'ease-out', fill: 'backwards' },
            )
          })
        },
      ],
      ...parts.map((part, i): [number, () => void] => [
        260 + i * 130,
        () =>
          agen.ke({
            x: box.x + part.offsetLeft + part.offsetWidth,
            y: box.y + part.offsetTop + part.offsetHeight / 2,
          }),
      ]),
      [260 + parts.length * 130 + 320, () => agen.pulang()],
      [260 + parts.length * 130 + 340, done],
    ])
  }

  hapus() {
    this.naskah.henti()
    this.frame.hidden = true
    this.ukuran = ''
    this.agen?.pulang()
  }

  private show(box: Kotak) {
    this.box = box
    const { style } = this.frame
    this.frame.hidden = box.w < 2 || box.h < 2
    style.transform = `translate(${box.x.toFixed(1)}px,${box.y.toFixed(1)}px)`
    style.width = `${box.w.toFixed(1)}px`
    style.height = `${box.h.toFixed(1)}px`
    this.ukuran = this.poin(box)
    this.label.textContent = this.ukuran
  }

  private poin({ w, h }: Kotak) {
    const real = (pixels: number) => Math.round((pixels / this.window.w) * (LEBAR / ZOOM))
    return `${real(w)} × ${real(h)}`
  }
}

/** The visitor's own pointer pulls frames on the canvas; a finger taps one, as it scrolls the page. */
export function kanvas(section: HTMLElement, bingkai: Bingkai, mulai?: () => void) {
  const window = section.querySelector('[data-jendela]') as HTMLElement
  const stage = section.firstElementChild as HTMLElement
  let from: Point | undefined
  const at = ({ clientX, clientY }: PointerEvent): Point => {
    const box = stage.getBoundingClientRect()
    return { x: clientX - box.x, y: clientY - box.y }
  }
  window.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    mulai?.()
    from = at(event)
    if (event.pointerType === 'mouse') window.setPointerCapture(event.pointerId)
  })
  window.addEventListener('pointermove', (event) => {
    if (from && event.pointerType === 'mouse') bingkai.tarik(from, at(event))
  })
  window.addEventListener('pointerup', (event) => {
    if (!from) return
    const to = at(event)
    if (Math.hypot(to.x - from.x, to.y - from.y) < 24) bingkai.ketuk(from)
    else bingkai.isi()
    from = undefined
  })
  window.addEventListener('pointercancel', () => {
    from = undefined
  })
}
