import { describe, expect, it } from 'vitest'
import { baca, rupiah } from '../src/pages/catatsaldo/baca'

const read = (line: string) => {
  const found = baca(line)
  return found && [found.jumlah, found.kategori, found.dompet]
}

describe('a typed line, read as the app reads it', () => {
  it.each([
    ['nasi goreng 45rb', 45_000, 'makan', 'BCA'],
    ['cilok 15rb pakai GoPay', 15_000, 'makan', 'GoPay'],
    ['gaji 2,5jt', 2_500_000, 'masuk', 'BCA'],
    ['token listrik Rp100.000 via dana', 100_000, 'tagihan', 'DANA'],
    ['gojek 18', 18_000, 'transport', 'BCA'],
    ['2 kopi 30 ribu', 30_000, 'makan', 'BCA'],
    ['parkir goceng tunai', 5000, 'transport', 'Tunai'],
    ['nonton 50k', 50_000, 'hiburan', 'BCA'],
    ['kado 125000', 125_000, 'lainnya', 'BCA'],
  ])('%s', (line, jumlah, kategori, dompet) => {
    expect(read(line)).toEqual([jumlah, kategori, dompet])
  })

  it('finds nothing without an amount that makes sense', () => {
    for (const line of ['', 'nasi goreng', 'kopi 0', 'rumah 99999999999']) {
      expect(baca(line)).toBeUndefined()
    }
  })

  it('knows where the amount stands', () => {
    const line = 'kopi 28rb pakai ovo'
    const found = baca(line)
    expect(line.slice(found?.dari, found?.sampai)).toBe('28rb')
  })

  it('writes the amount as the app does', () => {
    expect(rupiah(45_000)).toBe('Rp\u00a045.000')
    expect(rupiah(2_500_000, true)).toBe('+Rp\u00a02.500.000')
  })
})
