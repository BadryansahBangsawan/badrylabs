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

/**
 * Sets the figures of a time side by side with transforms, kerning included: a clock that runs then
 * moves no other thing on the page, and costs no layout. Places are in em, so they fit any size.
 */
export function jajarkan(figures: HTMLElement[]) {
  const line = figures[0]?.parentElement as HTMLElement
  const { fontFamily, fontWeight, fontSize, letterSpacing } = getComputedStyle(line)
  const pen = document.createElement('canvas').getContext('2d')
  const space = (Number.parseFloat(letterSpacing) || 0) / Number.parseFloat(fontSize)
  const steps = new Map<string, number>()
  if (pen) pen.font = `${fontWeight} 100px ${fontFamily}`

  /** From the start of the first figure of a pair to the start of the second. */
  function step(pair: string) {
    let known = steps.get(pair)
    if (known === undefined) {
      const width = (text: string) => (pen?.measureText(text).width ?? 0) / 100
      known = width(pair) - width(pair.slice(1)) + space
      steps.set(pair, known)
    }
    return known
  }

  let shown = ''
  function show(time: string) {
    shown = time
    let x = 0
    figures.forEach((figure, i) => {
      if (i > 0) x += step(time.slice(i - 1, i + 1))
      if (figure.textContent !== time[i]) figure.textContent = time[i] ?? ''
      figure.style.transform = `translateX(${x.toFixed(4)}em)`
    })
  }
  line.dataset.jajar = ''
  document.fonts.ready.then(() => {
    steps.clear()
    show(shown)
  })
  return show
}
