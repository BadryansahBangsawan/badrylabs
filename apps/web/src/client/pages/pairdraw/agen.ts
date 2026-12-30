/** The agents draw what the prompt asks for: a sketch, then grey, then finished. */
import type { Locale } from '@badrylabs/contract'
import { kata } from '../../../pages/pairdraw/kata'
import { type Bagian, bentuk, LAYAR, pilihLayar, type Tahap } from '../../../pages/pairdraw/layar'
import { type Kursor, Naskah } from './kursor'

const NAMA: Record<string, string> = {
  className: 'class',
  fontSize: 'font-size',
  textAnchor: 'text-anchor',
}

/** Milliseconds for the parts of one card, and from one card to the next. */
const KARTU = 560
const LANJUT = 620

const MASUK: Record<Tahap, Keyframe[]> = {
  sketsa: [{ clipPath: 'inset(-9% 105% -9% -9%)' }, { clipPath: 'inset(-9% -9% -9% -9%)' }],
  abu: [
    { transform: 'scaleY(0)', transformOrigin: '50% 0' },
    { transform: 'none', transformOrigin: '50% 0' },
  ],
  jadi: [{ transform: 'scale(0)' }, { transform: 'scale(1.07)' }, { transform: 'none' }],
}

export class Agen {
  readonly baris: HTMLInputElement
  /** The agents have drawn since the page was opened. */
  sudah = false
  private readonly cards: SVGSVGElement[]
  private readonly choices: HTMLElement[]
  private readonly news: HTMLElement
  private readonly bed: HTMLElement
  private readonly naskah = new Naskah()
  private readonly lang = document.documentElement.lang as Locale

  constructor(
    section: HTMLElement,
    /** Claude Code and Codex; without them the drawing is there at once. */
    private readonly kursor?: [Kursor, Kursor],
  ) {
    this.baris = section.querySelector('[data-baris]') as HTMLInputElement
    this.cards = [...section.querySelectorAll<SVGSVGElement>('[data-tahap]')]
    this.choices = [...section.querySelectorAll<HTMLElement>('[data-pilih]')]
    this.news = section.querySelector('[data-kabar]') as HTMLElement
    this.bed = section.querySelector('[data-tiga]') as HTMLElement
  }

  get perintah() {
    return this.baris.value.trim() || (LAYAR[this.lang][0]?.perintah ?? '')
  }

  /** Enter in the prompt sends it, a choice writes its line first. */
  dengar(kirim: () => void, berubah: () => void) {
    this.baris.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return
      event.preventDefault()
      kirim()
    })
    this.baris.addEventListener('input', berubah)
    for (const choice of this.choices) {
      choice.addEventListener('click', () => {
        this.baris.value = choice.dataset.pilih ?? ''
        berubah()
        kirim()
      })
    }
  }

  /** The cards are empty until the ball is there for the first time. */
  kosongkan() {
    if (!this.sudah) this.bed.dataset.kosong = ''
  }

  /** Shows the drawing of the page without drawing it. */
  tampil() {
    this.sudah = true
    delete this.bed.dataset.kosong
  }

  gambar() {
    const { cards, kursor, news, perintah } = this
    const t = kata()
    const screen = pilihLayar(perintah, this.lang)
    this.tampil()
    for (const choice of this.choices) {
      choice.setAttribute('aria-pressed', String(choice.dataset.pilih === perintah))
    }
    const groups = cards.map((card) => tulis(card, screen))
    const done = () => {
      news.textContent = `${t.selesai}: ${perintah}`
    }
    if (!kursor) {
      for (const card of cards) card.animate({ opacity: [0, 1] }, { duration: 120 })
      return done()
    }
    news.textContent = t.digambar

    const bed = this.bed.getBoundingClientRect()
    const steps: [number, () => void][] = []
    groups.forEach((parts, stage) => {
      const card = cards[stage] as SVGSVGElement
      const box = card.getBoundingClientRect()
      const k = box.width / 250
      const step = KARTU / screen.length
      parts.forEach((part, i) => {
        const at = stage * LANJUT + i * step
        part.animate(MASUK[card.dataset.tahap as Tahap], {
          duration: 260,
          delay: at,
          easing: 'ease-out',
          fill: 'backwards',
        })
        const { x, y, w, h } = screen[i] as Bagian
        // Each has a card of its own; the last one they finish together where there is room for both.
        const both = bed.width > 500 ? i % 2 : 0
        const who = kursor[stage === 2 ? both : stage] as Kursor
        const edge = stage === 2 ? 0.25 : 1
        const to = { x: box.x - bed.x + (x + w * edge) * k, y: box.y - bed.y + (y + h * 0.7) * k }
        steps.push([at, () => who.ke(to)])
      })
    })
    const end = 2 * LANJUT + KARTU + 160
    this.naskah.main([
      ...steps,
      [LANJUT + KARTU * 0.4, () => kursor[0].ke({ x: bed.width * 0.7, y: bed.height * 0.2 })],
      ...kursor.map((one): [number, () => void] => [end, () => one.pulang()]),
      [end, done],
    ])
  }
}

/** Puts the parts of a screen into a card, below its paper. */
function tulis(card: SVGSVGElement, screen: Bagian[]): SVGGElement[] {
  for (const old of card.querySelectorAll('[data-bagian]')) old.remove()
  const make = <T extends SVGElement>(tag: string) =>
    document.createElementNS('http://www.w3.org/2000/svg', tag) as T
  return screen.map((bagian) => {
    const group = make<SVGGElement>('g')
    group.dataset.bagian = ''
    for (const { tag, attr, isi } of bentuk(bagian, card.dataset.tahap as Tahap)) {
      const shape = make(tag)
      for (const [name, value] of Object.entries(attr)) {
        shape.setAttribute(NAMA[name] ?? name, String(value))
      }
      if (isi) shape.textContent = isi
      group.appendChild(shape)
    }
    card.appendChild(group)
    return group
  })
}
