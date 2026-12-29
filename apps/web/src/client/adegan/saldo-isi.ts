/** What scene 3 knows without physics; the page without motion uses it too. */
import type { Isi } from './toples'

/** The amount of the ball of the site; the drawn number has it in it. */
export const BOLA = 185_000
export const KELUAR = 3_760_000

/** New transactions, dropped one after the other. */
const transaksi = [
  { icon: 'coffee', jumlah: 28_000, nada: 2 },
  { icon: 'shopping-bag', jumlah: 135_000, nada: 1 },
  { icon: 'utensils', jumlah: 45_000, nada: 5 },
  { icon: 'car', jumlah: 62_000, nada: 3 },
  { icon: 'zap', jumlah: 200_000, nada: 1 },
  { icon: 'clapperboard', jumlah: 90_000, nada: 5 },
]
let berikut = 0

/** Written as the app writes it, in both languages. */
export const rupiah = (value: number) => Math.round(value).toLocaleString('id-ID')

export const cari = <T extends Element>(selector: string) =>
  document.querySelector<T>(`.saldo ${selector}`) as T

/** The number stands on the page of a phone and in the screen of the drawn phone. */
export function penulis() {
  const places = [...document.querySelectorAll('.saldo [data-keluar]')]
  return (value: number) => {
    const text = rupiah(value)
    for (const place of places) place.textContent = text
  }
}

/** Says the new sum to a screen reader. */
export function kabari(value: number) {
  cari('[data-kabar]').textContent = `Rp ${rupiah(value)}`
}

/** The drawn balls that this screen shows. */
export function isiToples(lebar: number, tinggi: number): Isi[] {
  const pile = cari<HTMLElement>('[data-tumpukan]')
  return [...pile.querySelectorAll<HTMLElement>('[data-isi]:not([data-baru])')]
    .map((element) => {
      const r = element.offsetWidth / 2
      return {
        element,
        x: lebar / 2 + element.offsetLeft + r,
        y: tinggi + element.offsetTop + r,
        r,
      }
    })
    .filter(({ x, r }) => r > 0 && x + r > -r && x - r < lebar + r)
}

/** A ball for the next transaction, bigger for more money; it stands at the foot of the pile. */
export function bolaBaru(bola: number) {
  const { icon, jumlah, nada } = transaksi[berikut++ % transaksi.length] as (typeof transaksi)[0]
  const r = bola * (0.42 + Math.sqrt(jumlah / 200_000) * 0.5)
  const element = document.createElement('span')
  element.className = `isi nada-${nada}`
  element.dataset.isi = ''
  element.dataset.baru = ''
  Object.assign(element.style, {
    left: `${-r}px`,
    bottom: `${-r}px`,
    width: `${2 * r}px`,
    height: `${2 * r}px`,
    fontSize: `${r * 0.78}px`,
  })
  element.innerHTML = `<svg class="ikon" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${icon}"/></svg>`
  cari('[data-tumpukan]').appendChild(element)
  return { element, r, jumlah }
}
