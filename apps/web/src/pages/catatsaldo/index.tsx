import type { Locale } from '@badrylabs/contract'
import type { CSSProperties } from 'react'
import avif from '../../scenes/gambar/catatsaldo.avif'
import webp from '../../scenes/gambar/catatsaldo.webp'
import { Maskot } from '../../scenes/saldo'
import type { PropHalaman } from '../data'
import {
  Gambar,
  Goresan,
  Kerangka,
  Lanjut,
  MerekHalaman,
  TautanPrivasi,
  TombolHalaman,
} from '../kerangka'
import { ikon, type Kategori, type Notifikasi, terkini } from './data'
import { type Butir, hp, laptop } from './tumpukan'

const teks = {
  id: {
    judul: ['Uangmu,', 'kelihatan'],
    layar:
      'Layar utama CatatSaldo: saldo Rp 12.480.000, kartu GoPay, Mandiri dan BCA, dan pengeluaran Desember Rp 3.760.000 sebagai bola di dalam toples.',
    ketik: ['Ketik', 'kayak chat'],
    kolom: 'Ketik transaksi',
    kirim: 'Catat',
    contoh: 'kopi 28rb',
    rincian: 'Makan · BCA · barusan',
    sendiri: ['Bayar,', 'kecatat', 'sendiri'],
    dibaca: 'Dibaca dari notifikasi bank dan e-wallet di HP kamu. Tinggal kamu cek.',
    notifikasi: 'Notifikasi',
    luring: ['Jalan tanpa', 'internet'],
    tambah: 'Jatuhin transaksi baru ke tumpukan',
    miring: 'Miringin HP',
  },
  en: {
    judul: ['See your', 'money'],
    layar:
      'The CatatSaldo home screen: a balance of Rp 12,480,000, GoPay, Mandiri and BCA cards, and Rp 3,760,000 spent in December shown as balls in a jar.',
    ketik: ['Type it', 'like a text'],
    kolom: 'Type a transaction',
    kirim: 'Log it',
    contoh: 'kopi 28rb',
    rincian: 'Food · BCA · just now',
    sendiri: ['You pay,', 'it logs', 'itself'],
    dibaca: 'Read from the bank and e-wallet alerts on your phone. You just check.',
    notifikasi: 'Notifications',
    luring: ['Works', 'offline'],
    tambah: 'Drop a new transaction into the pile',
    miring: 'Tilt the phone',
  },
}

const DOMPET =
  'M19 7L19 4C19 3.45 18.55 3 18 3L5 3C3.9 3 3 3.9 3 5C3 6.1 3.9 7 5 7L20 7C20.55 7 21 7.45 21 8L21 12L18 12C16.9 12 16 12.9 16 14C16 15.1 16.9 16 18 16L21 16C21.55 16 22 15.55 22 15L22 13C22 12.45 21.55 12 21 12M3 5L3 19C3 20.1 3.9 21 5 21L20 21C20.55 21 21 20.55 21 20L21 16'
const BANK =
  'M11.12 2.21C11.67 1.94 12.33 1.94 12.88 2.21L20.72 6.05C20.93 6.15 21.04 6.38 20.98 6.62C20.94 6.84 20.74 7 20.5 7L3.5 7C3.26 7 3.06 6.84 3.02 6.62C2.96 6.38 3.07 6.15 3.28 6.05L11.12 2.21ZM10 18L10 11M14 18L14 11M18 18L18 11M3 22L21 22M6 18L6 11'

/** An icon of a transaction out of the sprite of this page. */
const Isi = ({ nama }: { nama: Kategori }) => (
  <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
    <use href={`#k-${nama}`} />
  </svg>
)

const Turun = () => (
  <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
    <Goresan d={ikon.masuk} />
  </svg>
)

const Judul = ({ baris, h1 }: { baris: readonly string[]; h1?: boolean }) => {
  const Tag = h1 ? 'h1' : 'h2'
  return (
    <Tag>
      {baris.map((satu) => (
        <span key={satu}>{satu} </span>
      ))}
    </Tag>
  )
}

function Pesan({
  dari,
  jenis,
  warna,
  jam,
  lang,
  ...isi
}: Notifikasi & { jam: string; lang: Locale }) {
  return (
    <li className="pesan" data-pesan={isi.ikon} data-jenis={jenis} data-jumlah={isi.jumlah}>
      <span className="pesan-ikon" style={{ background: warna }}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <Goresan d={jenis === 'bank' ? BANK : DOMPET} />
        </svg>
      </span>
      <p>
        <b data-dari="">{dari}</b>
        <span data-teks="">{isi[lang]}</span>
      </p>
      <span className="pesan-jam" data-jam="">
        {jam}
      </span>
    </li>
  )
}

const Tumpukan = ({ isi, kelas }: { isi: readonly Butir[]; kelas: string }) => (
  <div className={`butiran ${kelas}`} data-butiran="" aria-hidden="true">
    {isi.map(([nama, tone, x, y, d, r]) => (
      <span
        key={`${x}/${y}`}
        className={`butir nada-${tone}`}
        data-butir=""
        style={{ '--x': x, '--y': y, '--d': d, '--r': `${r}deg` } as CSSProperties}
      >
        {nama && <Isi nama={nama} />}
      </span>
    ))}
  </div>
)

export function HalamanCatatsaldo({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  const semua = Object.keys(ikon) as Kategori[]
  return (
    <Kerangka
      app={app}
      apps={apps}
      lang={lang}
      bar="saldo"
      ikon={
        <>
          <span className="bola-ikon bola-ikon-catatsaldo-mula">
            <Turun />
          </span>
          {semua.map((nama) => (
            <span key={nama} className="bola-ikon" data-isi={nama}>
              <Isi nama={nama} />
            </span>
          ))}
        </>
      }
    >
      <section
        className="babak catatsaldo-mula"
        id="layar-pertama"
        data-adegan="catatsaldo-mula"
        data-bar="saldo"
      >
        <div className="lantai">
          <svg style={{ display: 'none' }} aria-hidden="true">
            {semua.map((nama) => (
              <symbol key={nama} id={`k-${nama}`} viewBox="0 0 24 24">
                <Goresan d={ikon[nama]} />
              </symbol>
            ))}
          </svg>
          <div className="kata">
            <MerekHalaman slug="catatsaldo" />
            <Judul baris={t.judul} h1 />
            <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="googleplay" />} />
          </div>
          <div className="ponsel" data-ponsel="">
            <picture>
              <source srcSet={avif} type="image/avif" />
              <img src={webp} width={780} height={1688} alt={t.layar} fetchPriority="high" />
            </picture>
            <Maskot />
            <span className="laci" data-jembatan="" aria-hidden="true">
              <i />
              <i />
            </span>
          </div>
          <span data-stasiun="">
            <Turun />
          </span>
        </div>
      </section>

      <section
        className="babak catatsaldo-ketik"
        id="ketik"
        data-adegan="catatsaldo-ketik"
        data-bar="catatsaldo-gelap"
      >
        <div className="lantai">
          <Judul baris={t.ketik} />
          <div className="kolom" data-kolom="">
            <div className="tulis">
              <div className="cermin" data-cermin="" aria-hidden="true">
                <span>nasi goreng </span>
                <span className="nominal">45rb</span>
                <i className="karet" />
              </div>
              <input
                type="text"
                data-tulis=""
                aria-label={t.kolom}
                placeholder={t.contoh}
                defaultValue="nasi goreng 45rb"
                maxLength={60}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="send"
              />
            </div>
            <button type="button" className="catat" data-kirim="" aria-label={t.kirim}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <Goresan d="M20 6L9 17L4 12" />
              </svg>
            </button>
          </div>
          <div className="hasil">
            <span data-stasiun="">
              <Isi nama="utensils" />
            </span>
            <p data-hasil="">
              <b data-jumlah="">Rp&nbsp;45.000</b>
              <span data-rincian="">{t.rincian}</span>
            </p>
          </div>
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>

      <section
        className="babak catatsaldo-sendiri"
        data-adegan="catatsaldo-sendiri"
        data-bar="catatsaldo-emas"
      >
        <div className="lantai">
          <div className="kata">
            <Judul baris={t.sendiri} />
            <p>{t.dibaca}</p>
          </div>
          <div className="pesanan">
            <span data-stasiun="">
              <Isi nama="car" />
            </span>
            <ul aria-label={t.notifikasi} data-pesanan="">
              {terkini.map((satu) => (
                <Pesan key={satu.dari} {...satu} lang={lang} />
              ))}
            </ul>
          </div>
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>

      <section
        className="babak catatsaldo-lubang"
        data-adegan="catatsaldo-lubang"
        data-bar="catatsaldo-gelap"
      >
        <div className="lantai">
          <button type="button" className="tambah" data-tambah="" aria-label={t.tambah} />
          <Tumpukan isi={laptop} kelas="laptop-saja" />
          <Tumpukan isi={hp} kelas="hp-saja" />
          <div className="kata">
            <Judul baris={t.luring} />
            <TombolHalaman
              app={app}
              lang={lang}
              kelas="tombol-ember"
              ikon={<Gambar nama="googleplay" />}
            />
            <Lanjut app={app} apps={apps} lang={lang} />
            <TautanPrivasi lang={lang} kelas="privasi" />
          </div>
          <button
            type="button"
            className="miring"
            data-miring=""
            aria-label={t.miring}
            aria-pressed="false"
            hidden
          >
            <Gambar nama="vibrate" />
          </button>
          <span data-stasiun="">
            <Isi nama="car" />
          </span>
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>
    </Kerangka>
  )
}
