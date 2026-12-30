import { ProductLogo } from '../shell/logos'
import {
  Adegan,
  Gambar,
  gaya,
  Ikon,
  Judul,
  Merek,
  type PropProduk,
  Stasiun,
  TombolApp,
} from './bagian'
import avif from './gambar/catatsaldo.avif'
import webp from './gambar/catatsaldo.webp'
import { tumpukan } from './saldo-tumpukan'

const teks = {
  id: {
    judul: 'Satu bola, satu transaksi',
    bulan: 'Keluar Desember',
    keluar: '3.760.000',
    tambah: 'Jatuhin transaksi baru ke toples',
    miring: 'Miringin HP',
    layar:
      'Layar utama CatatSaldo: saldo Rp 12.480.000, kartu GoPay, Mandiri dan BCA, dan pengeluaran Desember Rp 3.760.000 sebagai bola di dalam toples.',
  },
  en: {
    judul: 'One ball, one\u00a0transaction',
    bulan: 'Spent in December',
    keluar: '3.760.000',
    tambah: 'Drop a new transaction into the jar',
    miring: 'Tilt the phone',
    layar:
      'The CatatSaldo home screen: a balance of Rp 12,480,000, GoPay, Mandiri and BCA cards, and Rp 3,760,000 spent in December shown as balls in a jar.',
  },
}

export function Saldo({ app, lang }: PropProduk) {
  const t = teks[lang]
  return (
    <Adegan nama="saldo" id="catatsaldo">
      <div className="toples" data-toples>
        <svg className="bibir lebar" viewBox="0 0 714 46" aria-hidden="true">
          <path d="M0 46C0 20.6 20.6 0 46 0H610C660 0 664 46 714 46V48H0Z" fill="currentColor" />
        </svg>
        <svg className="bibir sempit" viewBox="0 0 264 36" aria-hidden="true">
          <path d="M0 34C0 15.2 15.2 0 34 0H190C226 0 228 36 264 36V38H0Z" fill="currentColor" />
        </svg>
        <button type="button" className="tambah" data-tambah aria-label={t.tambah} />
      </div>
      <div className="tumpukan" data-tumpukan aria-hidden="true">
        {tumpukan.map(({ icon, tone, laptop, phone }) => (
          <span
            key={`${laptop}/${phone}`}
            className={`isi nada-${tone}${laptop ? '' : ' hp-saja'}${phone ? '' : ' laptop-saja'}`}
            data-isi
            style={gaya({ ...letak('l', laptop ?? phone), ...letak('h', phone ?? laptop) })}
          >
            {icon && <Ikon nama={icon} />}
          </span>
        ))}
      </div>
      <div className="teks">
        <Merek nama="CatatSaldo" slug="catatsaldo" lang={lang}>
          <ProductLogo slug="catatsaldo" />
        </Merek>
        <Judul app={app} lang={lang} nama="CatatSaldo" bawaan={t.judul} />
        <TombolApp app={app} lang={lang} ikon="googleplay" />
      </div>
      <div className="keluar">
        <p className="bulan">
          {t.bulan}
          <Ikon nama="chevron-down" />
        </p>
        <p className="nilai">
          Rp <b data-keluar>{t.keluar}</b>
        </p>
      </div>
      <button
        type="button"
        className="miring"
        data-miring
        aria-label={t.miring}
        aria-pressed="false"
        hidden
      >
        <Ikon nama="vibrate" />
      </button>
      <output className="hanya-suara" data-kabar />
      <div className="layar" data-hp>
        <Gambar avif={avif} webp={webp} width={780} height={1688} alt={t.layar} />
        <b className="angka" data-keluar aria-hidden="true">
          {t.keluar}
        </b>
        <Maskot />
      </div>
      <Stasiun nama="saldo" />
    </Adegan>
  )
}

const letak = (awalan: 'l' | 'h', nilai: readonly number[] | null) => {
  const [x = 0, y = 0, d = 0, r = 0] = nilai ?? []
  return {
    [`--${awalan}x`]: x,
    [`--${awalan}y`]: y,
    [`--${awalan}d`]: d,
    [`--${awalan}r`]: `${r}deg`,
  }
}

/** The app's own mascot in its happy mood, lifted out of the screen so that it can move. */
export function Maskot() {
  return (
    <svg className="maskot" viewBox="0 0 160 160" aria-hidden="true" data-maskot>
      <g fill="none" stroke="#efc27e" strokeLinecap="round">
        <path d="M40 74C27 64 22 52 20 40" strokeWidth="10.5" data-lengan="kiri" />
        <path d="M120 74C133 64 138 52 140 40" strokeWidth="10.5" data-lengan="kanan" />
        <path d="M68 122L63 137M92 122L97 137" strokeWidth="12" />
      </g>
      <ellipse cx="80" cy="80" rx="47" ry="49" fill="#efc27e" />
      {[64, 96].map((x) => (
        <g key={x} data-mata>
          <ellipse cx={x} cy="72" rx="12.5" ry="15" fill="#fff" />
          <g data-pupil>
            <ellipse cx={x + 1} cy="71" rx="6.6" ry="8.2" fill="#17140f" />
            <circle cx={x + 3.4} cy="67.8" r="2.3" fill="#fff" />
          </g>
        </g>
      ))}
      <path d="M62 93H98C98 104 90 111.5 80 111.5C70 111.5 62 104 62 93Z" fill="#17140f" />
      <path
        d="M70 107C72 102 76 100.5 80 100.5C84 100.5 88 102 90 107C87 110 84 111.5 80 111.5C76 111.5 73 110 70 107Z"
        fill="#fff"
      />
    </svg>
  )
}
