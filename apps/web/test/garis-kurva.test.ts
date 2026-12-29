import { describe, expect, it } from 'vitest'
import { kurva, puncak, titik } from '../src/scenes/garis-kurva'

const hari = (...values: number[]) =>
  values.map((value, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, value }))

describe('the line of changes', () => {
  it('spreads the days over the width, the busiest at the top and an empty one at the bottom', () => {
    expect(titik(hari(0, 10, 5))).toEqual([
      { x: 0, y: 97.3 },
      { x: 500, y: 4.8 },
      { x: 1000, y: 51.1 },
    ])
  })

  it('stays a flat line without changes, and survives a single day', () => {
    expect(titik(hari(0, 0)).map(({ y }) => y)).toEqual([97.3, 97.3])
    expect(titik(hari(3))).toEqual([{ x: 0, y: 4.8 }])
  })

  it('is flat at every day', () => {
    expect(kurva(titik(hari(0, 10)))).toBe('M0 97.3C500 97.3 500 4.8 1000 4.8')
  })

  it('finds the highest point under a label, from the day before it', () => {
    const list = titik(hari(10, 0, 0, 5, 0))
    expect(puncak(list, 1, 2)).toBe(4.8)
    expect(puncak(list, 2, 2)).toBe(51.1)
    expect(puncak(list, 0, 1)).toBe(4.8)
  })
})
