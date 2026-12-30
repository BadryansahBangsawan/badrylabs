import { describe, expect, it } from 'vitest'
import {
  formatAgo,
  formatBytes,
  formatDay,
  formatDuration,
  formatPercent,
  formatRequests,
  formatShort,
  wibDay,
} from '../src/lib/format'

describe('numbers', () => {
  it.each([
    [41, '41'],
    [12_480, '12.480'],
    [128_450, '128 rb'],
    [999_999, '999 rb'],
    [1_204_000, '1,2 jt'],
    [2_500_000_000, '2,5 M'],
  ])('shortens %d to %s', (value, text) => expect(formatShort(value)).toBe(text))

  it('keeps small shares visible', () => {
    expect(formatPercent(0.0002)).toBe('0,02%')
    expect(formatPercent(0.004)).toBe('0,4%')
  })

  it('writes quotas like the drawing', () => {
    expect(formatRequests(400_000)).toBe('0,4 jt')
    expect(formatRequests(10_000_000)).toBe('10 jt')
    expect(formatBytes(8_400_000_000)).toBe('8,4 GB')
    expect(formatBytes(12_000_000)).toBe('12 MB')
  })
})

describe('time', () => {
  const now = Date.parse('2026-12-29T12:45:00Z')

  it('counts days in WIB', () => {
    expect(wibDay(Date.parse('2026-12-28T17:00:00Z'))).toBe('2026-12-29')
    expect(wibDay(Date.parse('2026-12-28T16:59:59Z'))).toBe('2026-12-28')
    expect(formatDay('2026-12-09')).toBe('9 Des')
  })

  it.each([
    ['2026-12-29T12:44:30Z', 'Baru saja'],
    ['2026-12-29T12:05:00Z', '40 menit lalu'],
    ['2026-12-29T08:00:00Z', '4 jam lalu'],
    ['2026-12-28T09:00:00Z', 'Kemarin'],
    ['2026-12-20T09:00:00Z', '20 Des'],
    ['2026-12-29T12:50:00Z', 'Baru saja'],
  ])('%s was %s', (at, text) => expect(formatAgo(at, now)).toBe(text))

  it('says a long outage in hours and days', () => {
    expect(formatDuration(4 * 60_000)).toEqual({ value: 4, unit: 'menit' })
    expect(formatDuration(130 * 60_000)).toEqual({ value: 2, unit: 'jam' })
    expect(formatDuration(3 * 86_400_000)).toEqual({ value: 3, unit: 'hari' })
  })
})
