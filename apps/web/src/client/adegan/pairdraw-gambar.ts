/** Draws scene 5 for a place of the end: curve, handles, selection and coordinates. */
import type { Point } from '../bola/scene'
import { garisKurva, kurva, UJUNG } from './pairdraw-kurva'

const still = garisKurva(kurva(UJUNG))

/** Where the keys take the end, 0 at rest to 1. */
export const denganTombol = (value: number): Point => ({
  x: UJUNG.x - 70 * value,
  y: UJUNG.y + 330 * value,
})
export const arti = ({ x, y }: Point) => `x ${Math.round(x)}, y ${Math.round(y)}`

export class Gambar {
  /** Pixels for one unit of the drawing. */
  skala = 1
  private readonly section = document.querySelector('.pairdraw') as HTMLElement
  private readonly curve = this.find<SVGPathElement>('[data-kurva]')
  private readonly arms = [...this.section.querySelectorAll('[data-handel] line')]
  private readonly knobs = [...this.section.querySelectorAll('[data-handel] rect')]
  private readonly ring = this.find<HTMLElement>('[data-seleksi]')
  private readonly label = this.find<HTMLElement>('[data-xy]')
  private seen = ''
  private bending = false

  find<T extends Element>(selector: string) {
    return this.section.querySelector<T>(selector) as T
  }

  /** Shows the handles while the visitor bends the curve. */
  tarik(on: boolean) {
    this.bending = on
    this.seen = ''
    this.section.toggleAttribute('data-tarik', on)
  }

  /** `share` of the curve is drawn; the selection around its end has `size` of its own. */
  ujung(at: Point, share = 1, size = 1) {
    const { ring, label, skala } = this
    this.draw(at, share)
    const move = `translate3d(${((at.x - UJUNG.x) * skala).toFixed(1)}px,${((at.y - UJUNG.y) * skala).toFixed(1)}px,0)`
    const turn = (at.x - UJUNG.x + at.y - UJUNG.y) / 300
    ring.style.transform = `${move} rotate(${turn.toFixed(3)}rad) scale(${size.toFixed(3)})`
    ring.style.opacity = share > 0 ? '1' : '0'
    label.style.transform = move
  }

  /** The selection jumps onto what it has caught. */
  tangkap() {
    this.ring.firstElementChild?.animate(
      { transform: ['scale(0.6)', 'scale(1.08)', 'scale(1)'] },
      { duration: 340, easing: 'ease-out' },
    )
  }

  private draw(at: Point, share: number) {
    const { curve, arms, knobs } = this
    const shape = kurva(at)
    const text = share < 1 ? still : garisKurva(shape)
    const key = `${text}${share.toFixed(3)}`
    if (key === this.seen) return
    this.seen = key
    curve.setAttribute('d', text)
    curve.style.strokeDasharray = share < 1 ? `${share.toFixed(3)} 2` : ''
    curve.style.visibility = share > 0 ? '' : 'hidden'
    if (!this.bending) return
    const size = 13 / this.skala
    const write = (element: Element | undefined, values: Record<string, number>) => {
      for (const [name, value] of Object.entries(values)) {
        element?.setAttribute(name, value.toFixed(1))
      }
    }
    const { a, p, q, b } = shape
    write(arms[0], { x1: a.x, y1: a.y, x2: p.x, y2: p.y })
    write(arms[1], { x1: b.x, y1: b.y, x2: q.x, y2: q.y })
    for (const [i, { x, y }] of [p, q].entries()) {
      write(knobs[i], { x: x - size / 2, y: y - size / 2, width: size, height: size })
    }
    this.label.textContent = `${Math.round(at.x)}, ${Math.round(at.y)}`
  }
}
