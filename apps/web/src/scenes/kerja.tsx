import screenAvif from '../assets/kerja-layar.avif'
import screenWebp from '../assets/kerja-layar.webp'
import { Android, ArrowUpRight, Camera, Check, Globe, Monitor } from '../shell/icons'
import { ProductLogo } from '../shell/logos'
import { type Bahasa, gaya, Merek, muat, type PropProduk } from './bagian'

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

/**
 * The phone of Yoga with the card that turns; also on the page of CatatKerja. There it is `utama`:
 * it stands in the first screen, so it loads at once, and the brand in the bar clears it.
 */
export function Telepon({ lang, utama = false }: { lang: Bahasa; utama?: boolean }) {
  return (
    <div className="hp" data-minggir={utama ? '' : undefined}>
      <picture>
        <source srcSet={screenAvif} type="image/avif" />
        <img
          src={screenWebp}
          width="1020"
          height="2160"
          alt={text[lang].screen}
          loading={utama ? 'eager' : 'lazy'}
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
  )
}

export function Kerja({ app, lang }: PropProduk) {
  const t = text[lang]
  const label = app.button[lang]
  const kelas = `tombol tombol-putih${label.length > 24 ? ' kerja-panjang' : ''}`
  return (
    <section className="adegan kerja" data-adegan="kerja" data-bar="kerja" id="catatkerja">
      <div className="panggung">
        <div className="centang" data-centang="" aria-hidden="true">
          <span className="centang-pendek" data-lengan="pendek" />
          <span className="centang-panjang" data-lengan="panjang" />
        </div>
        <div className="kerja-teks">
          <Merek nama="CatatKerja" slug="catatkerja" lang={lang}>
            <ProductLogo slug="catatkerja" />
          </Merek>
          <h2 style={gaya({ '--muat': muat(app.title[lang]) })}>{app.title[lang]}</h2>
          <div className="kerja-tombol">
            {app.link && app.status === 'shown' ? (
              <a className={kelas} href={app.link} data-app={app.slug}>
                {label}
                <ArrowUpRight />
              </a>
            ) : (
              <p className={kelas}>{label}</p>
            )}
            <span className="kerja-tempat" role="img" aria-label={t.places}>
              <Globe />
              <Android />
              <Monitor />
            </span>
          </div>
        </div>
        <span className="kerja-bola" data-stasiun="" />
        <Telepon lang={lang} />
      </div>
    </section>
  )
}
