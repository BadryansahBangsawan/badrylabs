/**
 * The screens the agents draw in the third section, as numbers in a card of 250 by 480. The page
 * and its script turn them into the same shapes: as a sketch, in grey, and finished.
 */
import type { Locale } from '@badrylabs/contract'

type Warna = 'ember' | 'tinta' | 'lembut'

export interface Bagian {
  x: number
  y: number
  w: number
  h: number
  /** Radius of the corners. */
  r: number
  warna?: Warna
  /** Only on the finished screen; without `warna` there is no shape around it. */
  teks?: string
  ukuran?: number
  /** Words begin at the left edge plus this; in the middle if left out. */
  kiri?: number
}

export interface Layar {
  /** The short name on the button. */
  nama: string
  /** The line in the prompt. */
  perintah: string
  /** A line with one of these words means this screen. */
  kunci: RegExp
  bagian: Bagian[]
}

const kotak = (x: number, y: number, w: number, h: number, r: number, warna: Warna): Bagian => ({
  x,
  y,
  w,
  h,
  r,
  warna,
})
const judul = (teks: string, y: number, ukuran = 34): Bagian => ({
  x: 20,
  y,
  w: 210,
  h: ukuran,
  r: 0,
  teks,
  ukuran,
})
const tombol = (teks: string): Bagian => ({
  ...kotak(28, 370, 194, 54, 27, 'tinta'),
  teks,
  ukuran: 17,
})
const isian = (teks: string, y: number): Bagian => ({
  ...kotak(28, y, 194, 48, 16, 'lembut'),
  teks,
  ukuran: 15,
  kiri: 18,
})
const orang = kotak(85, 60, 80, 80, 40, 'ember')

const batang = [70, 112, 88, 150, 120].map((tinggi, i) =>
  kotak(28 + i * 41, 320 - tinggi, 30, tinggi, 10, i === 3 ? 'ember' : 'lembut'),
)

export const LAYAR: Record<Locale, Layar[]> = {
  id: [
    {
      nama: 'masuk',
      perintah: 'bikin layar masuk',
      kunci: /masuk|login|sign|daftar|akun/i,
      bagian: [
        orang,
        judul('Halo lagi', 166),
        isian('Email', 230),
        isian('Kata sandi', 292),
        tombol('Masuk'),
      ],
    },
    {
      nama: 'harga',
      perintah: 'bikin kartu harga',
      kunci: /harga|paket|bayar|beli/i,
      bagian: [
        judul('Paket Tim', 66, 26),
        { ...kotak(28, 118, 194, 96, 24, 'ember'), teks: 'Rp 49rb', ukuran: 40 },
        isian('5 orang', 236),
        isian('Berkas bebas', 294),
        tombol('Pilih ini'),
      ],
    },
    {
      nama: 'profil',
      perintah: 'bikin halaman profil',
      kunci: /profil|orang|teman/i,
      bagian: [
        orang,
        judul('Sinta Ayu', 160, 30),
        { ...kotak(28, 214, 92, 72, 18, 'lembut'), teks: '24', ukuran: 28 },
        { ...kotak(130, 214, 92, 72, 18, 'lembut'), teks: '318', ukuran: 28 },
        kotak(28, 300, 194, 48, 16, 'lembut'),
        tombol('Ikuti'),
      ],
    },
    {
      nama: 'grafik',
      perintah: 'bikin grafik minggu ini',
      kunci: /grafik|laporan|statistik|minggu|bulan/i,
      bagian: [
        judul('Minggu ini', 58, 26),
        judul('1.284', 100, 44),
        ...batang,
        tombol('Lihat semua'),
      ],
    },
  ],
  en: [
    {
      nama: 'sign-in',
      perintah: 'make a sign-in screen',
      kunci: /sign|log ?in|account|register/i,
      bagian: [
        orang,
        judul('Hello again', 166),
        isian('Email', 230),
        isian('Password', 292),
        tombol('Sign in'),
      ],
    },
    {
      nama: 'pricing',
      perintah: 'make a pricing card',
      kunci: /pric|plan|pay|buy/i,
      bagian: [
        judul('Team plan', 66, 26),
        { ...kotak(28, 118, 194, 96, 24, 'ember'), teks: '$4', ukuran: 44 },
        isian('5 people', 236),
        isian('Any number of files', 294),
        tombol('Pick this'),
      ],
    },
    {
      nama: 'profile',
      perintah: 'make a profile page',
      kunci: /profile|people|person|friend/i,
      bagian: [
        orang,
        judul('Sinta Ayu', 160, 30),
        { ...kotak(28, 214, 92, 72, 18, 'lembut'), teks: '24', ukuran: 28 },
        { ...kotak(130, 214, 92, 72, 18, 'lembut'), teks: '318', ukuran: 28 },
        kotak(28, 300, 194, 48, 16, 'lembut'),
        tombol('Follow'),
      ],
    },
    {
      nama: 'chart',
      perintah: 'make a chart of this week',
      kunci: /chart|graph|report|week|month|stat/i,
      bagian: [judul('This week', 58, 26), judul('1,284', 100, 44), ...batang, tombol('See all')],
    },
  ],
}

const VERBS =
  /^\s*(tolong\s+)?(bikin(in)?|buat(in|kan)?|gambar(in|kan)?|desain|please|make|draw|design|create|build)\s+(me\s+)?((a|an|the|layar|halaman|sebuah)\s+)?/i

/** The screen a line asks for; one the page does not know gets its own words as the title. */
export function pilihLayar(baris: string, lang: Locale): Bagian[] {
  const known = LAYAR[lang].find(({ kunci }) => kunci.test(baris))
  if (known) return known.bagian
  const subject = baris.replace(VERBS, '').trim() || baris.trim()
  const short = subject.length > 22 ? `${subject.slice(0, 21).trimEnd()}…` : subject
  const title = short.charAt(0).toUpperCase() + short.slice(1)
  return [
    judul(title, 52, Math.min(30, Math.floor(340 / Math.max(title.length, 1)))),
    kotak(28, 104, 194, 130, 24, 'ember'),
    kotak(28, 250, 194, 40, 14, 'lembut'),
    kotak(28, 302, 122, 40, 14, 'lembut'),
    tombol(lang === 'id' ? 'Lanjut' : 'Next'),
  ]
}

export const TAHAP = ['sketsa', 'abu', 'jadi'] as const
export type Tahap = (typeof TAHAP)[number]

export interface Bentuk {
  tag: 'rect' | 'text'
  attr: Record<string, string | number>
  isi?: string
}

const KERTAS: Record<Warna, string> = { ember: '#ff5b2e', tinta: '#0a0a0b', lembut: '#f1f1f3' }
const ABU: Record<Warna, string> = { ember: '#47474d', tinta: '#5a5a62', lembut: '#3a3a40' }

/** The shapes of one part at one stage. */
export function bentuk(bagian: Bagian, tahap: Tahap): Bentuk[] {
  const { x, y, w, h, r, warna, teks, ukuran = 15, kiri } = bagian
  const box = { x, y, width: w, height: h, rx: r }
  if (tahap !== 'jadi') {
    if (!warna) return []
    if (tahap === 'abu') return [{ tag: 'rect', attr: { ...box, fill: ABU[warna] } }]
    return [{ tag: 'rect', attr: { ...box, className: 'garis-sketsa' } }]
  }
  const shapes: Bentuk[] = warna ? [{ tag: 'rect', attr: { ...box, fill: KERTAS[warna] } }] : []
  if (teks) {
    shapes.push({
      tag: 'text',
      isi: teks,
      attr: {
        x: kiri === undefined ? x + w / 2 : x + kiri,
        y: y + h / 2 + ukuran * 0.35,
        fontSize: ukuran,
        className: ukuran > 17 ? 'huruf-besar' : 'huruf-kecil',
        textAnchor: kiri === undefined ? 'middle' : 'start',
        fill: warna === 'tinta' ? '#ffffff' : kiri === undefined ? '#0a0a0b' : '#5c5c61',
      },
    })
  }
  return shapes
}
