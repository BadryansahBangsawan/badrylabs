import type { SiteApp } from '@badrylabs/contract'
import screenAvif from '../assets/kerja-layar.avif'
import screenWebp from '../assets/kerja-layar.webp'
import { Android, ArrowUpRight, Camera, Check, Globe, Monitor } from '../shell/icons'
import { ProductLogo } from '../shell/logos'

/** The texts of the drawing in the shape the published snapshot has. */
const sample: SiteApp = {
  slug: 'catatkerja',
  order: 0,
  status: 'shown',
  title: { id: 'Absen masuk, gaji beres', en: 'Clock in, get paid right' },
  button: { id: 'catatkerja.com', en: 'catatkerja.com' },
  link: 'https://catatkerja.com',
}

const text = {
  id: {
    places: 'Ada di web, Android, dan desktop',
    screen:
      'Layar CatatKerja milik Yoga Saputra: lokasi sesuai, sisa kasbon Rp600.000, 2 pekerjaan selesai',
  },
  en: {
    places: 'On the web, Android and desktop',
    screen:
      'CatatKerja screen of Yoga Saputra: location matches, Rp600.000 advance left, 2 jobs done',
  },
} as const

/** The app itself speaks Indonesian, so its card does too in both languages. */
function CardFace({ done }: { done: boolean }) {
  return (
    <div className={done ? 'kartu-muka kartu-hadir' : 'kartu-muka kartu-belum'}>
      <div className="kartu-atas">
        <span>{done ? 'Sudah absen masuk' : 'Belum absen masuk'}</span>
        <span>Cabang Utama</span>
      </div>
      <span className="kartu-jam" data-jam="">
        07:54
      </span>
      <span>Jam kerja 07:00–17:00</span>
      <span className="kartu-tombol">
        {done ? <Check /> : <Camera />}
        {done ? 'Hadir' : 'Absen masuk'}
      </span>
    </div>
  )
}

export function Kerja({ app = sample, lang = 'id' }: { app?: SiteApp; lang?: 'id' | 'en' }) {
  const t = text[lang]
  return (
    <section className="adegan kerja" data-adegan="kerja" data-bar="kerja" id="catatkerja">
      <div className="panggung">
        <div className="centang" data-centang="" aria-hidden="true">
          <span className="centang-pendek" data-lengan="pendek" />
          <span className="centang-panjang" data-lengan="panjang" />
        </div>
        <div className="kerja-teks">
          <div className="merek">
            <ProductLogo slug="catatkerja" />
            <span>CatatKerja</span>
          </div>
          <h2>{app.title[lang]}</h2>
          <div className="kerja-tombol">
            {app.link && (
              <a className="tombol tombol-putih" href={app.link}>
                {app.button[lang]}
                <ArrowUpRight />
              </a>
            )}
            <span className="kerja-tempat" role="img" aria-label={t.places}>
              <Globe />
              <Android />
              <Monitor />
            </span>
          </div>
        </div>
        <span className="kerja-bola" data-stasiun="" />
        <div className="hp">
          <picture>
            <source srcSet={screenAvif} type="image/avif" />
            <img
              src={screenWebp}
              width="1020"
              height="2160"
              alt={t.screen}
              loading="lazy"
              decoding="async"
            />
          </picture>
          <span className="hp-jam" data-jam="" aria-hidden="true">
            07:54
          </span>
          <div className="kartu" lang="id">
            <div className="kartu-dalam" data-kartu="">
              <CardFace done />
              <CardFace done={false} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
