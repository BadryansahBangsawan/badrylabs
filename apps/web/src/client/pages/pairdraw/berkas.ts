/** The big file name: a format takes the place of "fig" behind the same dot. */
import { FORMAT, kata } from '../../../pages/pairdraw/kata'

export class Berkas {
  nilai = 0
  private readonly word: HTMLElement
  private readonly title: HTMLElement
  private readonly news: HTMLElement
  private readonly buttons: HTMLElement[]

  constructor(
    private readonly section: HTMLElement,
    private readonly gerak: () => boolean,
  ) {
    const find = (selector: string) => section.querySelector(selector) as HTMLElement
    this.word = find('[data-huruf]')
    this.title = find('[data-kata]')
    this.news = find('[data-kabar]')
    this.buttons = [...section.querySelectorAll<HTMLElement>('[data-format]')]
  }

  get huruf() {
    return [...this.word.children] as HTMLElement[]
  }

  arti(nilai = this.nilai) {
    const t = kata()
    return `.${FORMAT[nilai]}, ${nilai === 0 ? t.bukaSimpan : t.jadi}`
  }

  /** A tap on a button chooses its format, a second one goes back to `.fig`. */
  dengar(pilih: (nilai: number) => void) {
    this.buttons.forEach((button, i) => {
      button.addEventListener('click', () => pilih(this.nilai === i + 1 ? 0 : i + 1))
    })
  }

  pilih(nilai: number) {
    if (nilai === this.nilai) return
    this.nilai = nilai
    const t = kata()
    this.buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i + 1 === nilai))
    })
    this.word.replaceChildren(
      ...[...(FORMAT[nilai] ?? '')].map((letter) =>
        Object.assign(document.createElement('span'), { textContent: letter }),
      ),
    )
    this.muat()
    this.title.textContent = nilai === 0 ? t.berkas : t.ekspor
    this.news.textContent = this.arti()
    if (!this.gerak()) {
      this.word.animate({ opacity: [0, 1] }, { duration: 120 })
      return
    }
    this.huruf.forEach((letter, i) => {
      letter.animate(
        {
          transform: ['translateY(30%) scale(0.2, 0)', 'translateY(-6%) scale(0.96, 1.08)', 'none'],
        },
        { duration: 340, delay: 60 + i * 55, easing: 'ease-out', fill: 'backwards' },
      )
    })
  }

  /** A longer word is set smaller, so that it keeps the room of the drawn one. */
  muat() {
    const { word, title } = this
    word.style.transform = ''
    if (this.nilai === 0) return
    const box = word.getBoundingClientRect()
    const beside = title.getBoundingClientRect()
    const stage = this.section.getBoundingClientRect()
    const end = beside.left > box.left + 40 ? beside.left - 24 : stage.right - 20
    word.style.transform = `scale(${Math.min(1, (end - box.left) / box.width).toFixed(3)})`
  }
}
