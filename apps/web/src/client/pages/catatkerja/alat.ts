/** What the four scenes of the page share. */
import type { Ukuran } from '../../bola/scene'

export const TENANG = matchMedia('(prefers-reduced-motion: reduce)').matches

export const inggris = document.documentElement.lang === 'en'

/** The first element of a scene that matches. */
export const cari = <T extends HTMLElement>(adegan: string, selector: string) =>
  document.querySelector<T>(`[data-adegan="${adegan}"] ${selector}`) as T

export const semua = (adegan: string, selector: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-adegan="${adegan}"] ${selector}`),
]

/**
 * Screens of scrolling as `pada` of a stage that is not one window high: `layar(ukuran, -0.5)` is
 * the moment the top of the stage is half a window above its place at the top.
 */
export const layar = ({ tinggi }: Ukuran, jumlah: number) => (jumlah * innerHeight) / tinggi

/** A figure that is hit hops and settles. */
export function lonjak(element: Element, tinggi: number, tunda = 0) {
  element.animate(
    {
      transform: [
        'none',
        `translateY(${-tinggi}px)`,
        'none',
        `translateY(${-tinggi * 0.22}px)`,
        'none',
      ],
      offset: [0, 0.32, 0.66, 0.82, 1],
      easing: ['ease-out', 'ease-in', 'ease-out', 'ease-in'],
    },
    { duration: 460, delay: tunda },
  )
}

/** Rolls the number in `element` from `dari` to `ke`; a new call takes over from the last one. */
export function gulirAngka(element: HTMLElement, tulis: (nilai: number) => string) {
  let frame = 0
  return (dari: number, ke: number, lama: number) => {
    cancelAnimationFrame(frame)
    if (TENANG || lama === 0) {
      element.textContent = tulis(ke)
      return
    }
    const mulai = performance.now()
    const langkah = (now: number) => {
      const t = Math.min(Math.max((now - mulai) / lama, 0), 1)
      const nilai = dari + (ke - dari) * (1 - (1 - t) ** 3)
      element.textContent = tulis(t === 1 ? ke : Math.round(nilai / 1000) * 1000)
      if (t < 1) frame = requestAnimationFrame(langkah)
    }
    frame = requestAnimationFrame(langkah)
  }
}

export const getar = (lama = 14) => {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(lama)
}
