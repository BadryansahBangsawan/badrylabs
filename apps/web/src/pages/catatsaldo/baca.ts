/** Reads a typed line the way the app does: amount, category and wallet, on the device. */
import type { Kategori } from './data'

export interface Bacaan {
  jumlah: number
  masuk: boolean
  ikon: Kategori
  /** Key of the category in `KATEGORI`. */
  kategori: keyof typeof KATEGORI
  dompet: string
  /** Where the amount stands in the line. */
  dari: number
  sampai: number
}

export const KATEGORI = {
  makan: { ikon: 'utensils', id: 'Makan', en: 'Food' },
  transport: { ikon: 'car', id: 'Transport', en: 'Transport' },
  belanja: { ikon: 'shopping-bag', id: 'Belanja', en: 'Shopping' },
  tagihan: { ikon: 'zap', id: 'Tagihan', en: 'Bills' },
  hiburan: { ikon: 'clapperboard', id: 'Hiburan', en: 'Fun' },
  masuk: { ikon: 'masuk', id: 'Masuk', en: 'Income' },
  lainnya: { ikon: 'lain', id: 'Lainnya', en: 'Other' },
} as const satisfies Record<string, { ikon: Kategori; id: string; en: string }>

/** The first rule with a word in the line wins. */
const KATA: readonly (readonly [keyof typeof KATEGORI, RegExp])[] = [
  ['masuk', /\b(gaji|gajian|bonus|thr|cashback|refund|dibayar|masuk|komisi|salary|paid me)\b/],
  [
    'tagihan',
    /\b(listrik|token|pln|pdam|wifi|internet|pulsa|kuota|paket data|bpjs|cicilan|tagihan|electricity|bill|bills|phone credit)\b/,
  ],
  [
    'transport',
    /\b(gojek|grab|ojek|ojol|bensin|pertalite|pertamax|parkir|tol|kereta|krl|mrt|bus|busway|angkot|taksi|travel|tiket pesawat|taxi|fuel|parking|train|ride)\b/,
  ],
  [
    'hiburan',
    /\b(nonton|bioskop|film|netflix|spotify|game|konser|karaoke|main|movie|cinema|concert)\b/,
  ],
  [
    'makan',
    /\b(nasi|makan|sarapan|kopi|teh|es|bakso|mie|mi|ayam|soto|sate|geprek|cilok|gorengan|martabak|roti|jajan|minum|warteg|padang|seblak|boba|bubur|pecel|rendang|food|rice|lunch|dinner|breakfast|coffee|tea|noodles|snack|snacks)\b/,
  ],
  [
    'belanja',
    /\b(belanja|baju|sepatu|celana|sabun|sampo|beras|telur|sayur|pasar|indomaret|alfamart|shopee|tokopedia|skincare|tas|shopping|groceries|shirt|shoes)\b/,
  ],
]

const DOMPET: readonly (readonly [string, RegExp])[] = [
  ['ShopeePay', /\bshopeepay\b/],
  ['GoPay', /\bgopay\b/],
  ['OVO', /\bovo\b/],
  ['DANA', /\bdana\b/],
  ['BCA', /\bbca\b/],
  ['Mandiri', /\b(mandiri|livin)\b/],
  ['BRI', /\b(bri|brimo)\b/],
  ['BNI', /\b(bni|wondr)\b/],
  ['Tunai', /\b(tunai|cash)\b/],
]

/** Everyday words for an amount. */
const SEBUTAN: Record<string, number> = {
  seceng: 1000,
  goceng: 5000,
  ceban: 10_000,
  goban: 50_000,
  sejuta: 1_000_000,
}

const ANGKA =
  /(?<![\w.,])(rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d{1,2})?)(?:\s*(rb|ribu|k|jt|juta))?(?![\w]|[.,]\d)/gi
const TERBANYAK = 999_999_999

interface Nominal {
  jumlah: number
  dari: number
  sampai: number
  /** It says that it is money, so it wins over a bare number such as "2 kopi". */
  pasti: boolean
}

function nominal(line: string): Nominal | undefined {
  const found: Nominal[] = []
  for (const match of line.matchAll(ANGKA)) {
    const [all, rp, digits = '', unit = ''] = match
    const grouped = /^\d{1,3}([.,]\d{3})+$/.test(digits)
    let jumlah = grouped ? Number(digits.replace(/[.,]/g, '')) : Number(digits.replace(',', '.'))
    if (/^(rb|ribu|k)$/i.test(unit)) jumlah *= 1000
    else if (unit) jumlah *= 1_000_000
    // The app reads a bare number under a thousand as thousands.
    else if (!rp && jumlah < 1000) jumlah *= 1000
    jumlah = Math.round(jumlah)
    if (jumlah <= 0 || jumlah > TERBANYAK) continue
    const pasti = Boolean(rp || unit || grouped || Number(digits) >= 1000)
    found.push({ jumlah, dari: match.index, sampai: match.index + all.length, pasti })
  }
  for (const match of line.matchAll(/[a-z]+/gi)) {
    const jumlah = SEBUTAN[match[0].toLowerCase()]
    if (!jumlah) continue
    found.push({ jumlah, dari: match.index, sampai: match.index + match[0].length, pasti: true })
  }
  return found.find(({ pasti }) => pasti) ?? found.at(-1)
}

/** Nothing without an amount: then the app does not save either. */
export function baca(line: string): Bacaan | undefined {
  const found = nominal(line)
  if (!found) return undefined
  const words = line.toLowerCase()
  const kategori = KATA.find(([, test]) => test.test(words))?.[0] ?? 'lainnya'
  const { jumlah, dari, sampai } = found
  return {
    jumlah,
    dari,
    sampai,
    kategori,
    masuk: kategori === 'masuk',
    ikon: KATEGORI[kategori].ikon,
    dompet: DOMPET.find(([, test]) => test.test(words))?.[0] ?? 'BCA',
  }
}

/** Written as the app writes it, in both languages. By hand: the first `Intl` format costs a frame. */
export const rupiah = (jumlah: number, masuk = false) =>
  `${masuk ? '+' : ''}Rp\u00a0${String(Math.round(jumlah)).replace(/\B(?=(\d{3})+$)/g, '.')}`
