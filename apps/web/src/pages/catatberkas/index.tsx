import type { PropHalaman } from '../data'
import {
  Gambar,
  Goresan,
  Istirahat,
  Kerangka,
  Lanjut,
  MerekHalaman,
  TautanNgobrol,
  TautanPrivasi,
  TombolHalaman,
} from '../kerangka'
import { HASIL, PILIHAN, pilihanAwal } from './ukuran'

/** A headline with the line breaks of the drawing; `styles/pages/catatberkas.css` sets the lines. */
const teks = {
  id: {
    judul: ['KTP', 'sampai F4,', 'kefoto rapi'],
    rana: 'Foto semua kertasnya',
    rapi: 'KTP, struk, A4, dan F4 udah lurus',
    bayangan: ['Bayangan', 'hilang'],
    geser: 'Geser batas buat hapus bayangan',
    bersih: 'bersih',
    ukuran: ['Kegedean?', 'Pencet'],
    batas: 'Ukuran paling besar',
    tekan: 'Tekan berkas 2,4 MB',
    jadi: 'jadi',
    akhir: ['Gratis.', 'Tanpa iklan,', 'tanpa cap'],
    lempar: 'Lempar bola ke mukanya',
    kedip: 'Kena, dia ngedip',
  },
  en: {
    judul: ['ID card', 'to F4,', 'all straight'],
    rana: 'Take a photo of all the papers',
    rapi: 'ID card, receipt, A4 and F4 are straight',
    bayangan: ['Shadows', 'gone'],
    geser: 'Move the edge to wipe the shadow away',
    bersih: 'clean',
    ukuran: ['Too big?', 'Squash it'],
    batas: 'Largest size',
    tekan: 'Press the 2.4 MB file',
    jadi: 'becomes',
    akhir: ['Free.', 'No ads,', 'no watermark'],
    lempar: 'Throw the ball at its face',
    kedip: 'Hit, it blinked',
  },
}

const Baris = ({ kata }: { kata: string[] }) =>
  kata.map((satu) => (
    <span key={satu} className="baris">
      {satu}{' '}
    </span>
  ))

/** Lengths of the lines of a paper, in units of the drawing on a laptop. */
const GARIS = {
  a4: [356, 335, 349, 214, 356, 335, 349, 214, 356, 335, 349],
  f4: [370, 348, 363, 222, 370, 348, 363, 222, 370, 348, 363, 222],
  struk: [126, 118, 123, 76, 126, 118, 123, 76],
  ktp: [88, 83, 86, 53],
  surat: [720, 677, 706, 432, 720, 677, 706, 432, 720],
}

const Garis = ({ dari, penuh }: { dari: keyof typeof GARIS; penuh: number }) => (
  <span className="cb-garis">
    {GARIS[dari].map((panjang, i) => (
      <i
        // biome-ignore lint/suspicious/noArrayIndexKey: the lines never change
        key={i}
        style={{ width: `${((panjang / penuh) * 100).toFixed(1)}%` }}
      />
    ))}
  </span>
)

const Bingkai = () => (
  <span className="cb-bingkai" data-bingkai="">
    <i className="kiri-atas" />
    <i className="kanan-atas" />
    <i className="kiri-bawah" />
    <i className="kanan-bawah" />
  </span>
)

const Surat = () => (
  <>
    <p>Surat keterangan kerja</p>
    <Garis dari="surat" penuh={720} />
  </>
)

export function HalamanCatatberkas({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka
      app={app}
      apps={apps}
      lang={lang}
      bar="berkas"
      ikon={
        <span className="bola-ikon bola-ikon-catatberkas-bayangan">
          <Geser />
        </span>
      }
    >
      <section
        className="babak catatberkas-mula"
        id="layar-pertama"
        data-adegan="catatberkas-mula"
        data-bar="berkas"
      >
        <div className="lantai">
          <MerekHalaman slug="catatberkas" />
          <h1>
            <Baris kata={t.judul} />
          </h1>
          {app.status === 'building' ? (
            <p className="status">
              <Gambar nama="hammer" />
              {app.button[lang]}
            </p>
          ) : (
            <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="googleplay" />} />
          )}
          {/* Papers of an Indonesian desk in both languages: they are the thing, not the interface. */}
          <div className="cb-tumpukan" data-tumpukan="" lang="id">
            <div className="cb-kertas cb-f4" data-kertas="f4">
              <p>Formulir pendaftaran</p>
              <Garis dari="f4" penuh={370} />
              <Bingkai />
            </div>
            <div className="cb-kertas cb-a4" data-kertas="a4" data-jembatan="" data-minggir="">
              <p>Surat keterangan</p>
              <Garis dari="a4" penuh={356} />
              <Bingkai />
            </div>
            <div className="cb-kertas cb-struk" data-kertas="struk">
              <p>Toko Sagu</p>
              <Garis dari="struk" penuh={126} />
              <p className="cb-jumlah">Rp 86.500</p>
              <Bingkai />
            </div>
            <div className="cb-kertas cb-ktp" data-kertas="ktp">
              <p>KTP</p>
              <Garis dari="ktp" penuh={88} />
              <span className="cb-foto" />
              <Bingkai />
            </div>
          </div>
          <button type="button" className="cb-rana" data-rana="" aria-label={t.rana}>
            <Istirahat />
          </button>
          <span className="cb-kilat" data-kilat="" />
          <output className="hanya-suara" data-kabar="" data-kata={t.rapi} />
        </div>
      </section>

      <section
        className="babak catatberkas-bayangan"
        data-adegan="catatberkas-bayangan"
        data-bar="catatberkas-gelap"
      >
        <div className="lantai">
          <h2>
            <Baris kata={t.bayangan} />
          </h2>
          <div className="cb-surat alas" data-surat="" lang="id">
            <Surat />
            <div className="cb-sebelum" data-sebelum="" aria-hidden="true">
              <Surat />
              <Tangan />
            </div>
          </div>
          <span className="cb-batas" data-batas="" />
          <svg className="cb-lengkung" aria-hidden="true">
            <path data-lengkung="" />
          </svg>
          <input
            type="range"
            className="cb-geser"
            data-geser=""
            data-kata={t.bersih}
            min="0"
            max="100"
            step="5"
            defaultValue="50"
            aria-label={t.geser}
            hidden
          />
          <span className="cb-pegangan" data-stasiun="">
            <Geser />
          </span>
        </div>
      </section>

      <section
        className="babak catatberkas-ukuran"
        data-adegan="catatberkas-ukuran"
        data-bar="catatberkas-biru"
      >
        <div className="lantai">
          <h2>
            <Baris kata={t.ukuran} />
          </h2>
          <div className="cb-asli" data-minggir="">
            <p>{lang === 'id' ? '2,4 MB' : '2.4 MB'}</p>
          </div>
          <div className="cb-kecil" data-berkas="">
            <output className="cb-angka" data-hasil="">
              {PILIHAN.map((pilihan) => (
                <span key={pilihan} className={`cb-hasil-${pilihan}`}>
                  {HASIL[lang][pilihan]}
                </span>
              ))}
            </output>
            <span className="cb-angka" data-hitung="" aria-hidden="true" />
          </div>
          <span className="cb-meja" />
          <fieldset className="cb-pilihan">
            <legend className="hanya-suara">{t.batas}</legend>
            {PILIHAN.map((pilihan) => (
              <label key={pilihan}>
                <input
                  type="radio"
                  name="ukuran"
                  value={pilihan}
                  defaultChecked={pilihan === pilihanAwal}
                />
                <span>{pilihan === 1000 ? '1 MB' : `${pilihan} KB`}</span>
              </label>
            ))}
          </fieldset>
          <span data-stasiun="" data-kata={t.tekan} data-jadi={t.jadi} />
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>

      <section
        className="babak catatberkas-akhir"
        data-adegan="catatberkas-akhir"
        data-bar="berkas"
      >
        <div className="lantai">
          <h2>
            <Baris kata={t.akhir} />
          </h2>
          <div className="cb-jalan">
            <TautanNgobrol lang={lang} kelas="tombol tombol-hitam" />
            <Lanjut app={app} apps={apps} lang={lang} />
            <TautanPrivasi lang={lang} kelas="cb-privasi" />
          </div>
          <div className="cb-muka" data-muka="">
            <i data-mata="" />
            <i data-mata="" />
          </div>
          <Folder />
          <span data-stasiun="" data-kata={t.lempar} />
          <output className="hanya-suara" data-kabar="" data-kata={t.kedip} />
        </div>
      </section>
    </Kerangka>
  )
}

const Geser = () => (
  <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
    <Goresan d="M9 7L4 12L9 17M15 7L20 12L15 17" />
  </svg>
)

/** The shadow of the hand that held the phone, `Bayangan tangan` of the drawing. */
const Tangan = () => (
  <>
    <svg className="cb-tangan hanya-hp" viewBox="0 0 166 470" aria-hidden="true">
      <path d="M0 0L166 0C140 141 158 235 79 310C35 367 26 470 0 470L0 0Z" />
    </svg>
    <svg className="cb-tangan hanya-laptop" viewBox="0 0 409 700" aria-hidden="true">
      <path d="M0 0L409 0C344 210 387 350 194 462C86 546 65 700 0 700L0 0Z" />
    </svg>
  </>
)

/** The folder of the logo, `Map` of the drawing; it goes on to both edges of a wide window. */
const Folder = () => (
  <>
    <svg className="cb-map hanya-hp" viewBox="0 0 390 200" aria-hidden="true">
      <path data-map="" d="M-400 0L150 0C214 0 196 40 260 40L790 40L790 200L-400 200Z" />
    </svg>
    <svg className="cb-map hanya-laptop" viewBox="0 0 1440 300" aria-hidden="true">
      <path data-map="" d="M-1500 0L560 0C760 0 700 110 900 110L2940 110L2940 300L-1500 300Z" />
    </svg>
  </>
)
