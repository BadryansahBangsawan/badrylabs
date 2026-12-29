import type { DayValue } from '@badrylabs/contract'

/** The line lives in a box of 1000 by 100, stretched by CSS. */
const LEBAR = 1000
const PUNCAK = 4.8
const DASAR = 97.3

export interface Titik {
  x: number
  y: number
}

export function titik(changes: readonly DayValue[]): Titik[] {
  const max = Math.max(1, ...changes.map((hari) => hari.value))
  const akhir = Math.max(1, changes.length - 1)
  return changes.map((hari, i) => ({
    x: bulat((i / akhir) * LEBAR),
    y: bulat(DASAR - (DASAR - PUNCAK) * (hari.value / max)),
  }))
}

/** Flat at every day, so that the ball can rest on each of them. */
export function kurva(list: readonly Titik[]): string {
  return list
    .map(({ x, y }, i) => {
      const lalu = list[i - 1]
      if (!lalu) return `M${x} ${y}`
      const tengah = bulat((lalu.x + x) / 2)
      return `C${tengah} ${lalu.y} ${tengah} ${y} ${x} ${y}`
    })
    .join('')
}

/** The highest point of the line under a label that covers `hari` days from the one before `i`. */
export function puncak(list: readonly Titik[], i: number, hari: number): number {
  return Math.min(...list.slice(Math.max(0, i - 1), i + hari).map(({ y }) => y))
}

const bulat = (n: number) => Math.round(n * 10) / 10
