/** What is on /awet: invented amounts, the junk of an invented Mac and the readings of its panel. */
import type { Locale } from '@badrylabs/contract'

/** The charge limit as the page opens, and how far Awet lets it go. */
export const BATAS = { awal: 80, rendah: 50, tinggi: 100, langkah: 5 }

export type NamaSampah = 'xcode' | 'node' | 'kembar' | 'log'

/** The junk, the largest first; `gb` in tenths, so that the sum stays exact. */
export const SAMPAH: {
  id: NamaSampah
  gb: number
  nama: Record<Locale, string>
  isi: Record<Locale, string>
}[] = [
  {
    id: 'xcode',
    gb: 142,
    nama: { id: 'Cache Xcode', en: 'Xcode cache' },
    isi: { id: 'DerivedData', en: 'DerivedData' },
  },
  {
    id: 'node',
    gb: 96,
    nama: { id: 'node_modules', en: 'node_modules' },
    isi: { id: '3 proyek lama', en: '3 old projects' },
  },
  {
    id: 'kembar',
    gb: 34,
    nama: { id: 'File kembar', en: 'Duplicates' },
    isi: { id: '12 salinan', en: '12 copies' },
  },
  {
    id: 'log',
    gb: 11,
    nama: { id: 'Log', en: 'Logs' },
    isi: { id: '214 file', en: '214 files' },
  },
]

export const SEMUA = SAMPAH.reduce((sum, { gb }) => sum + gb, 0)

const koma = (teks: string, lang: Locale) => (lang === 'id' ? teks.replace('.', ',') : teks)

/** 283 is "28,3 GB". */
export const gb = (tenths: number, lang: Locale) =>
  `${koma(tenths === 0 ? '0' : (tenths / 10).toFixed(1), lang)} GB`

export type NamaBejana = 'prosesor' | 'memori' | 'gpu' | 'suhu' | 'disk'

/** The five gauges of the panel, in its order. `tinggi` is how full each one is, 0 to 1. */
export const UKURAN: {
  id: NamaBejana
  tinggi: number
  nilai: Record<Locale, string>
  nama: Record<Locale, string>
}[] = [
  {
    id: 'prosesor',
    tinggi: 0.18,
    nilai: { id: '18%', en: '18%' },
    nama: { id: 'Prosesor', en: 'CPU' },
  },
  {
    id: 'memori',
    tinggi: 0.63,
    nilai: { id: '15,2', en: '15.2' },
    nama: { id: 'Memori', en: 'Memory' },
  },
  { id: 'gpu', tinggi: 0.09, nilai: { id: '9%', en: '9%' }, nama: { id: 'GPU', en: 'GPU' } },
  {
    id: 'suhu',
    tinggi: 0.41,
    nilai: { id: '48 °C', en: '48 °C' },
    nama: { id: 'Suhu chip', en: 'Chip temp' },
  },
  {
    id: 'disk',
    tinggi: 0.965,
    nilai: { id: '17,8', en: '17.8' },
    nama: { id: 'GB kosong', en: 'GB free' },
  },
]

/** Height of the liquid in a vessel 100 high, as Awet draws it. */
export const permukaan = (tinggi: number) => 96 - 92 * tinggi

/** The vessels of Awet itself, each in a box of 100. */
export const BEJANA: Record<NamaBejana, { badan: string; garis: string; titik?: string }> = {
  prosesor: {
    badan:
      'M29 16L71 16Q84 16 84 29L84 71Q84 84 71 84L29 84Q16 84 16 71L16 29Q16 16 29 16ZM33 5L35 5Q38 5 38 8L38 16Q38 19 35 19L33 19Q30 19 30 16L30 8Q30 5 33 5ZM33 81L35 81Q38 81 38 84L38 92Q38 95 35 95L33 95Q30 95 30 92L30 84Q30 81 33 81ZM8 30L16 30Q19 30 19 33L19 35Q19 38 16 38L8 38Q5 38 5 35L5 33Q5 30 8 30ZM84 30L92 30Q95 30 95 33L95 35Q95 38 92 38L84 38Q81 38 81 35L81 33Q81 30 84 30ZM49 5L51 5Q54 5 54 8L54 16Q54 19 51 19L49 19Q46 19 46 16L46 8Q46 5 49 5ZM49 81L51 81Q54 81 54 84L54 92Q54 95 51 95L49 95Q46 95 46 92L46 84Q46 81 49 81ZM8 46L16 46Q19 46 19 49L19 51Q19 54 16 54L8 54Q5 54 5 51L5 49Q5 46 8 46ZM84 46L92 46Q95 46 95 49L95 51Q95 54 92 54L84 54Q81 54 81 51L81 49Q81 46 84 46ZM65 5L67 5Q70 5 70 8L70 16Q70 19 67 19L65 19Q62 19 62 16L62 8Q62 5 65 5ZM65 81L67 81Q70 81 70 84L70 92Q70 95 67 95L65 95Q62 95 62 92L62 84Q62 81 65 81ZM8 62L16 62Q19 62 19 65L19 67Q19 70 16 70L8 70Q5 70 5 67L5 65Q5 62 8 62ZM84 62L92 62Q95 62 95 65L95 67Q95 70 92 70L84 70Q81 70 81 67L81 65Q81 62 84 62Z',
    garis: 'M41 35L59 35Q65 35 65 41L65 59Q65 65 59 65L41 65Q35 65 35 59L35 41Q35 35 41 35Z',
  },
  memori: {
    badan:
      'M14 28L86 28Q95 28 95 37L95 71Q95 80 86 80L14 80Q5 80 5 71L5 37Q5 28 14 28ZM17 74L19 74Q22 74 22 77L22 92Q22 95 19 95L17 95Q14 95 14 92L14 77Q14 74 17 74ZM34 74L36 74Q39 74 39 77L39 92Q39 95 36 95L34 95Q31 95 31 92L31 77Q31 74 34 74ZM51 74L53 74Q56 74 56 77L56 92Q56 95 53 95L51 95Q48 95 48 92L48 77Q48 74 51 74ZM68 74L70 74Q73 74 73 77L73 92Q73 95 70 95L68 95Q65 95 65 92L65 77Q65 74 68 74ZM83 74L85 74Q88 74 88 77L88 92Q88 95 85 95L83 95Q80 95 80 92L80 77Q80 74 83 74Z',
    garis: 'M24 42L24 62M41 42L41 62M59 42L59 62M76 42L76 62',
  },
  gpu: {
    badan: 'M8 88A46 46 0 1 1 92 88Q90 95 83 95L17 95Q10 95 8 88Z',
    garis: 'M50 68L68 44M24 66L28 66M50 38L50 41',
    titik:
      'M50 63C53.314 63 56 65.686 56 69C56 72.314 53.314 75 50 75C46.686 75 44 72.314 44 69C44 65.686 46.686 63 50 63Z',
  },
  suhu: {
    badan: 'M34 20Q34 4 50 4Q66 4 66 20L66 53Q76 60 76 71Q76 95 50 96Q24 95 24 71Q24 60 34 53Z',
    garis: 'M50 34L50 68',
    titik:
      'M50 62C54.971 62 59 66.029 59 71C59 75.971 54.971 80 50 80C45.029 80 41 75.971 41 71C41 66.029 45.029 62 50 62Z',
  },
  disk: {
    badan:
      'M27 13L73 13Q80 13 83 20L95 52L95 83Q95 95 83 95L17 95Q5 95 5 83L5 52L17 20Q20 13 27 13Z',
    garis: 'M8 57L92 57M62 76L78 76',
    titik:
      'M22 72C24.209 72 26 73.791 26 76C26 78.209 24.209 80 22 80C19.791 80 18 78.209 18 76C18 73.791 19.791 72 22 72Z',
  },
}

/** `jumlah` waves of a sine as a path from `x`, each `lebar` wide, around the height `y`. */
export function sinus(x: number, y: number, lebar: number, tinggi: number, jumlah: number) {
  const q = lebar / 4
  const n = (value: number) => Number(value.toFixed(2))
  let path = `M${n(x)} ${n(y)}`
  for (let i = 0; i < jumlah * 4; i++) {
    const side = i % 4 < 2 ? -tinggi : tinggi
    const from = x + i * q
    const [a, b, end] = i % 2 ? [1, 0.5123, 0] : [0.5123, 1, 1]
    const [c, d] = i % 2 ? [0.3619, 0.6739] : [0.3261, 0.6381]
    path += `C${n(from + c * q)} ${n(y + side * a)} ${n(from + d * q)} ${n(y + side * b)} ${n(from + q)} ${n(y + side * end)}`
  }
  return path
}
