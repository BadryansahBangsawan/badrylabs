/** Draws the big curve for a place of its end: curve, handles, selection and coordinates. */
import { BIDANG, type Bidang, jalur, lengkung } from '../../../pages/pairdraw/kurva'
import type { Point } from '../../bola/scene'

export class Ujung {
  bidang: Bidang = BIDANG.laptop
  /** Pixels for one unit of the drawing. */
  skala = 1
  private readonly boards: SVGSVGElement[]
  private board: SVGSVGElement
  private readonly ring: HTMLElement
  private readonly label: HTMLElement
  private seen = ''

  constructor(private readonly section: HTMLElement) {
    this.boards = [...section.querySelectorAll<SVGSVGElement>('[data-bidang]')]
    this.board = this.boards[0] as SVGSVGElement
    this.ring = section.querySelector('[data-cincin]') as HTMLElement
    this.label = section.querySelector('[data-xy]') as HTMLElement
  }

  /** Finds the board the window shows; true if there is one. */
  ukur() {
    this.board = this.boards.find((one) => one.getBoundingClientRect().width > 0) ?? this.board
    this.bidang = BIDANG[this.board.dataset.bidang as keyof typeof BIDANG]
    this.skala = this.board.getBoundingClientRect().width / this.bidang.lebar
    this.seen = ''
  }

  /** Shows the handles while the visitor bends the curve. */
  tarik(on: boolean) {
    this.section.toggleAttribute('data-tarik', on)
  }

  arti({ x, y }: Point) {
    return `x ${Math.round(x)}, y ${Math.round(y)}`
  }

  /** Where the keys take the end, 0 at rest to 1. */
  denganTombol(nilai: number): Point {
    const { bola, tinggi } = this.bidang
    return { x: bola.x - tinggi * 0.22 * nilai, y: bola.y + tinggi * 0.48 * nilai }
  }

  /** `at` is the centre of the ball, in units. */
  gambar(at: Point) {
    const { bidang, board, skala } = this
    const shape = lengkung(bidang, at)
    const text = jalur(shape)
    if (text === this.seen) return
    this.seen = text
    board.querySelector('path')?.setAttribute('d', text)
    const dx = at.x - bidang.bola.x
    const dy = at.y - bidang.bola.y
    this.ring.style.transform = `translate3d(${(dx * skala).toFixed(1)}px,${(dy * skala).toFixed(1)}px,0)`
    const circle = this.ring.firstElementChild as SVGSVGElement
    circle.style.transform = `rotate(${((dx + dy) / 260).toFixed(3)}rad)`
    if (!this.section.hasAttribute('data-tarik')) return
    this.label.textContent = `${Math.round(at.x)}, ${Math.round(at.y)}`
    const size = 13 / skala
    const { a, p, q, b } = shape
    const lines = board.querySelectorAll('.handel line')
    const knobs = board.querySelectorAll('.handel rect')
    const write = (element: Element | undefined, values: Record<string, number>) => {
      for (const [name, value] of Object.entries(values)) {
        element?.setAttribute(name, value.toFixed(1))
      }
    }
    write(lines[0], { x1: a.x, y1: a.y, x2: p.x, y2: p.y })
    write(lines[1], { x1: b.x, y1: b.y, x2: q.x, y2: q.y })
    for (const [i, { x, y }] of [p, q].entries()) {
      write(knobs[i], { x: x - size / 2, y: y - size / 2, width: size, height: size })
    }
  }
}
