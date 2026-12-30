/** The drawn pit as the scripts read it. */
import { rupiah } from '../../../pages/catatsaldo/baca'
import type { Isi } from '../../adegan/toples'
import { lang } from './isi'

/** The drawn balls that this screen shows. */
export function isiLubang(section: HTMLElement, lebar: number, tinggi: number): Isi[] {
  return [...section.querySelectorAll<HTMLElement>('[data-butir]')]
    .filter(({ offsetWidth }) => offsetWidth > 0)
    .map((element) => {
      const r = element.offsetWidth / 2
      const x = lebar / 2 + element.offsetLeft + r
      return { element, x, y: tinggi + element.offsetTop + r, r }
    })
}

/** The heap of this screen. */
export const tumpukan = (section: HTMLElement) =>
  [...section.querySelectorAll<HTMLElement>('[data-butiran]')].find(
    (one) => getComputedStyle(one).display !== 'none',
  ) as HTMLElement

/** What is said when one drops in. */
export const masukKata = (jumlah: number, income: boolean) =>
  `${rupiah(jumlah, income)} ${lang === 'en' ? 'dropped in' : 'masuk ke tumpukan'}`
