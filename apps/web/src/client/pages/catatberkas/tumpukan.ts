/** The pile of papers of the first screen: where each one lies, and where it lies in a photo. */

export interface Letak {
  /** From its place in the drawing, in pixels; `putar` in degrees. */
  x: number
  y: number
  putar: number
  skala: number
}

export interface Kertas {
  element: HTMLElement
  bingkai: HTMLElement
  /** Middle and size in the pile, in pixels, before any movement. */
  x: number
  y: number
  w: number
  h: number
  berantakan: Letak
  rapi: Letak
}

export const tulisLetak = ({ x, y, putar, skala }: Letak) =>
  `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${putar.toFixed(2)}deg) scale(${skala.toFixed(3)})`

/**
 * Straight, side by side from ID card to F4, all on one scale and on one line: the receipt stands
 * on the card, then A4, then F4.
 */
export function bacaTumpukan(tumpukan: HTMLElement): Kertas[] {
  const { offsetWidth: lebar, offsetHeight: tinggi } = tumpukan
  const papers = [...tumpukan.querySelectorAll<HTMLElement>('[data-kertas]')].map((element) => {
    const { offsetLeft, offsetTop, offsetWidth: w, offsetHeight: h } = element
    const miring = Number.parseFloat(getComputedStyle(element).getPropertyValue('--miring'))
    return {
      element,
      bingkai: element.querySelector('[data-bingkai]') as HTMLElement,
      x: offsetLeft + w / 2,
      y: offsetTop + h / 2,
      w,
      h,
      berantakan: { x: 0, y: 0, putar: miring, skala: 1 },
      rapi: { x: 0, y: 0, putar: 0, skala: 1 },
    }
  })
  const of = (name: string) =>
    papers.find(({ element }) => element.dataset.kertas === name) as Kertas
  const [ktp, struk, a4, f4] = [of('ktp'), of('struk'), of('a4'), of('f4')]
  const gap = lebar * 0.03
  const skala = Math.min((lebar - 2 * gap) / (ktp.w + a4.w + f4.w), tinggi / f4.h)
  const wide = (ktp.w + a4.w + f4.w) * skala + 2 * gap
  const foot = (tinggi + f4.h * skala) / 2
  let left = (lebar - wide) / 2
  const put = (paper: Kertas, middle: number, bottom: number) => {
    paper.rapi = {
      x: middle - paper.x,
      y: bottom - (paper.h * skala) / 2 - paper.y,
      putar: 0,
      skala,
    }
  }
  put(ktp, left + (ktp.w * skala) / 2, foot)
  put(struk, left + (ktp.w * skala) / 2, foot - ktp.h * skala - gap)
  left += ktp.w * skala + gap
  put(a4, left + (a4.w * skala) / 2, foot)
  left += a4.w * skala + gap
  put(f4, left + (f4.w * skala) / 2, foot)
  return papers
}
