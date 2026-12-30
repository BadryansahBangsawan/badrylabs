/**
 * /awet: a dive on one cord. The ball hangs on it and sinks through deeper and deeper water: it
 * sets the surface, knocks on the junk that floats there, peeks at the notch and rests on the floor.
 */
import type { SiteApp } from '@badrylabs/contract'
import type { PropHalaman } from '../data'
import {
  Gambar,
  Goresan,
  Istirahat,
  Kerangka,
  Lanjut,
  MerekHalaman,
  TombolHalaman,
} from '../kerangka'
import { BATAS, gb, SAMPAH, SEMUA } from './isi'
import { Pulau } from './pulau'

const teks = {
  id: {
    judul: ['Mac', 'awet'],
    isi: 'Batas ngecas, disk, aplikasi, dan SSD, satu tempat.',
    sampah: 'sampah,',
    ngapung: 'ngapung sendiri',
    dulu: 'Dilihat dulu, baru dibuang.',
    lihat: 'lihat isinya',
    notch: ['Nongol', 'dari notch'],
    lirik: 'Prosesor, memori, suhu, dan sisa disk, tinggal lirik.',
    segera: ['Bentar lagi', 'muncul'],
    ada: ['Udah nongol', 'ke atas'],
    butuh: 'macOS 14 ke atas. Batas ngecas butuh MacBook Apple Silicon.',
  },
  en: {
    judul: ['Macs', 'last'],
    isi: 'Charge limit, disk, apps and SSD, all in one place.',
    sampah: 'of junk,',
    ngapung: 'floating up',
    dulu: 'You see it first, then it goes.',
    lihat: 'see what is inside',
    notch: ['Peeks from', 'the notch'],
    lirik: 'CPU, memory, temperature and free disk, one glance away.',
    segera: ['Surfacing', 'soon'],
    ada: ['Up at', 'the surface'],
    butuh: 'macOS 14 or later. The charge limit needs an Apple silicon MacBook.',
  },
}

const GITHUB = 'https://github.com/BadryansahBangsawan/Awet'

/** The eye of the drawing. */
const Mata = () => (
  <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
    <Goresan d="M2.06 12.35A1 1 0 0 1 2.06 11.65A10.75 10.75 0 0 1 21.94 11.65A1 1 0 0 1 21.94 12.35A10.75 10.75 0 0 1 2.06 12.35ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12" />
  </svg>
)

const Baris = ({ kata }: { kata: string[] }) =>
  kata.map((satu, i) => (
    <span key={satu} className="ruas">
      {i > 0 && ' '}
      {satu}
    </span>
  ))

const terbit = ({ link, status }: SiteApp) => link !== null && status === 'shown'

export function HalamanAwet({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka
      app={app}
      apps={apps}
      lang={lang}
      bar="awet"
      ikon={
        <>
          <span className="bola-ikon bola-ikon-awet-mula">
            <Gambar nama="chevrons-up-down" />
          </span>
          <span className="bola-ikon bola-persen" data-persen="">
            {BATAS.awal}
          </span>
          <span className="bola-ikon bola-ikon-awet-dangkal">
            <Gambar nama="trash-2" />
          </span>
          <span className="bola-ikon bola-ikon-awet-dalam">
            <Mata />
          </span>
        </>
      }
    >
      {/* The one cord, drawn by the script; without it every section shows its own piece. */}
      <svg className="awet-tali-hidup" aria-hidden="true">
        <path data-tali-awet="" />
      </svg>

      <section
        className="babak awet-mula"
        id="layar-pertama"
        data-adegan="awet-mula"
        data-bar="awet"
      >
        <div className="lantai">
          <span className="awet-tali" />
          <MerekHalaman slug="awet" polos />
          <div className="awet-kata">
            <h1>
              <Baris kata={t.judul} />
            </h1>
            <p>{t.isi}</p>
          </div>
          <div className="awet-air" data-air="" data-jembatan="" aria-hidden="true">
            <svg viewBox="0 0 1440 28" preserveAspectRatio="none" aria-hidden="true">
              <path
                className="ombak-laptop"
                d="M0 12.26C240 -3.74 420 -3.74 720 10.26C1000 22.26 1200 20.26 1440 6.26V54H0Z"
              />
              <path
                className="ombak-hp"
                d="M0 13.76C258 -4.24 480 -4.24 738 11.76C997 25.76 1218 23.76 1440 7.76V54H0Z"
              />
            </svg>
            <span className="badan" />
            <div className="dalam" data-dalam="">
              <div className="awet-kata" data-basah-kata="">
                <p className="h1">
                  <Baris kata={t.judul} />
                </p>
                <p>{t.isi}</p>
              </div>
            </div>
          </div>
          <div className="batas" data-batas="">
            <span data-stasiun="">
              <Gambar nama="chevrons-up-down" />
            </span>
          </div>
        </div>
      </section>

      <section className="babak awet-dangkal" data-adegan="awet-dangkal" data-bar="awet-dangkal">
        <div className="lantai">
          <span className="awet-tali" />
          <h2>
            <span className="ruas">
              <span data-sisa="">{gb(SEMUA, lang)}</span> <span>{t.sampah}</span>
            </span>{' '}
            <span className="ruas" data-ngapung="">
              {t.ngapung}
            </span>
          </h2>
          <ul>
            {SAMPAH.map(({ id, gb: besar, nama, isi }) => (
              <li key={id} className={`gelembung-${id}`}>
                <button type="button" data-gelembung={id} data-minggir="">
                  <b>{gb(besar, lang)}</b> <span data-nama="">{nama[lang]}</span>
                  <span className="hanya-suara" data-isi-sampah={isi[lang]}>
                    , {t.lihat}
                  </span>
                  <Gambar nama="trash-2" />
                </button>
              </li>
            ))}
          </ul>
          <p>{t.dulu}</p>
          <span data-stasiun="">
            <Gambar nama="trash-2" />
          </span>
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>

      <section className="babak awet-dalam" data-adegan="awet-dalam" data-bar="awet-dalam">
        <div className="lantai">
          <span className="awet-tali" />
          <Pulau lang={lang} />
          <div className="awet-lirik">
            <h2>
              <Baris kata={t.notch} />
            </h2>
            <p>{t.lirik}</p>
          </div>
          <span data-stasiun="">
            <Mata />
          </span>
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>

      <section className="babak awet-dasar" data-adegan="awet-dasar" data-bar="awet-dasar">
        <div className="lantai">
          <span className="awet-tali" />
          <h2>
            <Baris kata={terbit(app) ? t.ada : t.segera} />
          </h2>
          <div className="awet-tombol">
            <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="apple" />} />
            <a className="tombol tombol-putih" href={GITHUB}>
              <Gambar nama="github" />
              <span>GitHub</span>
            </a>
          </div>
          <p>{t.butuh}</p>
          <svg
            className="dasar-laut"
            viewBox="0 0 1440 207"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              className="ombak-laptop"
              d="M0 46.92C260 -13.08 460 -13.08 760 32.92C1040 74.92 1220 56.92 1440 16.92V207H0Z"
            />
            <path
              className="ombak-hp"
              d="M0 35.5C295 -9.4 554 -9.4 812 22.3C1071 51.3 1255 40.8 1440 9.1V207H0Z"
            />
          </svg>
          <Lanjut app={app} apps={apps} lang={lang} />
          <Istirahat />
        </div>
      </section>
    </Kerangka>
  )
}
