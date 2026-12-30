/** What the page and its scripts both know. Names and amounts are invented. */
import { garis } from '../../scenes/ikon'

/** The icons of the balls. `masuk` is money that comes in, `lain` a line without a known word. */
export const ikon = {
  utensils: garis.utensils,
  car: garis.car,
  'shopping-bag': garis['shopping-bag'],
  zap: garis.zap,
  clapperboard: garis.clapperboard,
  coffee: garis.coffee,
  masuk: 'M12 5L12 19M19 12L12 19L5 12',
  lain: 'M5 12L5.01 12M12 12L12.01 12M19 12L19.01 12',
} as const

export type Kategori = keyof typeof ikon

export interface Notifikasi {
  dari: string
  jenis: 'dompet' | 'bank'
  /** Ground of the icon, from the drawing or the brand. */
  warna: string
  id: string
  en: string
  ikon: Kategori
  jumlah: number
}

/** The three of the drawing, the newest first. */
export const terkini: readonly (Notifikasi & { jam: string })[] = [
  {
    dari: 'GoPay',
    jenis: 'dompet',
    warna: '#00739b',
    id: 'Pembayaran Rp28.000 ke Grab berhasil',
    en: 'Payment of Rp28.000 to Grab went through',
    jam: '10.30',
    ikon: 'car',
    jumlah: 28_000,
  },
  {
    dari: 'BCA',
    jenis: 'bank',
    warna: '#0058a8',
    id: 'Debit Rp377.000, belanja bulanan',
    en: 'Debit of Rp377.000, monthly groceries',
    jam: '09.00',
    ikon: 'shopping-bag',
    jumlah: 377_000,
  },
  {
    dari: 'Bank Mandiri',
    jenis: 'bank',
    warna: '#8a5a0b',
    id: 'Dana masuk Rp2.500.000',
    en: 'Rp2.500.000 received',
    jam: '08.15',
    ikon: 'masuk',
    jumlah: 2_500_000,
  },
]

/** What the ball shakes out of the phone after those, one after the other. */
export const berikutnya: readonly Notifikasi[] = [
  {
    dari: 'DANA',
    jenis: 'dompet',
    warna: '#0b6fc4',
    id: 'Bayar Rp22.000 ke Kopi Senja berhasil',
    en: 'Paid Rp22.000 to Kopi Senja',
    ikon: 'utensils',
    jumlah: 22_000,
  },
  {
    dari: 'BRImo',
    jenis: 'bank',
    warna: '#00529c',
    id: 'Pembelian token listrik Rp100.000 berhasil',
    en: 'Electricity token of Rp100.000 bought',
    ikon: 'zap',
    jumlah: 100_000,
  },
  {
    dari: 'ShopeePay',
    jenis: 'dompet',
    warna: '#c93a1b',
    id: 'Pembayaran Rp64.000 berhasil',
    en: 'Payment of Rp64.000 went through',
    ikon: 'shopping-bag',
    jumlah: 64_000,
  },
  {
    dari: 'wondr by BNI',
    jenis: 'bank',
    warna: '#005e6a',
    id: 'Dana masuk Rp350.000',
    en: 'Rp350.000 received',
    ikon: 'masuk',
    jumlah: 350_000,
  },
]
