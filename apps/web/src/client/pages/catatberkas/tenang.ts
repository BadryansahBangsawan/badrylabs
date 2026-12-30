/**
 * /catatberkas for a visitor who asked for less motion: the same controls, each with its end state
 * at once, and what changed fades in. The sizes of screen 3 need no script at all.
 */
import { bunyi } from '../../bunyi'
import { bacaTumpukan, tulisLetak } from './tumpukan'

/** docs/motion.md: a change is a fade of 120 ms. */
const fade = (element: Element | null) => element?.animate({ opacity: [0, 1] }, { duration: 120 })

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)

function mula() {
  const pile = find('[data-tumpukan]')
  const news = find('.catatberkas-mula [data-kabar]')
  if (!pile) return
  let straight = false
  const lay = () => {
    for (const { element, rapi } of bacaTumpukan(pile))
      element.style.transform = straight ? tulisLetak(rapi) : ''
  }
  find('[data-rana]')?.addEventListener('click', () => {
    straight = !straight
    bunyi('rana')
    lay()
    fade(pile)
    if (news) news.textContent = straight ? (news.dataset.kata ?? '') : ''
  })
  addEventListener('resize', lay, { passive: true })
}

function bayangan() {
  const range = find<HTMLInputElement>('[data-geser]')
  const section = find('.catatberkas-bayangan')
  if (!range || !section) return
  const say = () =>
    range.setAttribute('aria-valuetext', `${100 - Number(range.value)}% ${range.dataset.kata}`)
  const start = Number(getComputedStyle(section).getPropertyValue('--bagian')) * 100
  range.step = '1'
  range.value = String(start)
  range.step = '5'
  range.hidden = false
  say()
  range.addEventListener('input', () => {
    section.style.setProperty('--bagian', String(Number(range.value) / 100))
    say()
  })
}

function ukuran() {
  for (const radio of document.querySelectorAll('.catatberkas-ukuran input'))
    radio.addEventListener('change', () => fade(find('[data-berkas]')))
}

export function mulai() {
  mula()
  bayangan()
  ukuran()
}
