import { ProductLogo } from '../shell/logos'
import { Adegan, Judul, Merek, type PropProduk, Stasiun, TombolApp, TombolGitHub } from './bagian'

const teks = {
  id: {
    judul: 'Gambar bareng agen AI',
    kamu: 'Kamu',
    agen: 'Agen AI',
    tarik: 'Tarik ujung kurva',
  },
  en: {
    judul: 'Design with AI agents',
    kamu: 'You',
    agen: 'AI agent',
    tarik: 'Drag the end of the curve',
  },
}

export function Pairdraw({ app, lang }: PropProduk) {
  const t = teks[lang]
  return (
    <Adegan
      nama="pairdraw"
      id="pairdraw"
      atas={
        <div className="bidang">
          <Kursor nama="agen" label={t.agen} />
          <span className="xy" data-xy aria-hidden="true" />
        </div>
      }
    >
      <div className="bidang" data-bidang>
        <svg viewBox="0 0 624 624" aria-hidden="true">
          <path
            className="kurva"
            d="M108 408C108 248.9 236.9 120 396 120"
            fill="none"
            stroke="#fff"
            strokeWidth="72"
            pathLength="1"
            data-kurva
          />
          <path
            d="M0 408H216V624H0ZM72 480V552H144V480Z"
            fill="#fff"
            fillRule="evenodd"
            data-gagang
          />
          <g className="handel" data-handel>
            <line />
            <line />
            <rect />
            <rect />
          </g>
        </svg>
        <button type="button" className="ujung" data-ujung aria-label={t.tarik}>
          <Stasiun nama="pairdraw" />
        </button>
        <svg className="seleksi" aria-hidden="true" data-seleksi>
          <circle cx="50%" cy="50%" fill="none" stroke="currentColor" />
        </svg>
      </div>
      <div className="teks">
        <Merek nama="Pairdraw" slug="pairdraw" lang={lang}>
          <ProductLogo slug="pairdraw" polos />
        </Merek>
        <div className="bingkai" data-bingkai>
          <Judul app={app} lang={lang} nama="Pairdraw" bawaan={t.judul} panjang={21} />
          {['kiri-atas', 'kanan-atas', 'kiri-bawah', 'kanan-bawah'].map((sudut) => (
            <span key={sudut} className={`pegangan ${sudut}`} data-pegangan={sudut} />
          ))}
          <Kursor nama="kamu" label={t.kamu} />
        </div>
        <div className="tombol-baris">
          <TombolApp app={app} lang={lang} ikon="download" />
          <TombolGitHub repo="pairdraw" />
        </div>
      </div>
    </Adegan>
  )
}

function Kursor({ nama, label }: { nama: 'agen' | 'kamu'; label: string }) {
  return (
    <span className={`kursor ${nama}`} data-kursor={nama}>
      <svg viewBox="0 0 34 36" aria-hidden="true">
        <path d="M3 3L31 13.5L18.5 18.5L12.5 31Z" fill="currentColor" stroke="#fff" />
      </svg>
      <span>{label}</span>
    </span>
  )
}
