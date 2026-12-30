/**
 * /catatkerja: one working day, and the ball is its sun. It rises at 07.54, knocks the advances off
 * the balance, sets at 17.02 and lands as the check on the payslip.
 */
import type { Locale } from '@badrylabs/contract'
import { gaya } from '../../scenes/bagian'
import { Telepon } from '../../scenes/kerja'
import { Android, ArrowUpRight, Check, Globe, Monitor } from '../../shell/icons'
import type { PropHalaman } from '../data'
import {
  Istirahat,
  Kerangka,
  Lanjut,
  MerekHalaman,
  TautanPrivasi,
  TombolHalaman,
} from '../kerangka'
import { HARI, jamKe, KASBON, rupiah, SLIP } from './hari'

const teks = {
  id: {
    judul: 'Selfie, langsung masuk',
    tempat: 'Ada di web, Android, dan desktop',
    kasbon: ['Kasbon,', 'kepotong sendiri'],
    sisa: 'Kasbon Yoga',
    dipotong: 'Dipotong pas gajian, yang lama dulu.',
    sinyal: 'Sinyal hilang? Absennya disimpan di HP, terkirim begitu nyambung.',
    gajian: ['Gajian,', 'beres'],
    bulan: 'Desember',
    bersih: 'Gaji bersih',
    slip: ['Gaji pokok', '2 pekerjaan', 'Potongan kasbon'],
  },
  en: {
    judul: 'Selfie, clocked in',
    tempat: 'On the web, Android and desktop',
    kasbon: ['Advance,', 'settled on payday'],
    sisa: "Yoga's advances",
    dipotong: 'Taken from the next pay, oldest first.',
    sinyal: 'No signal? The clock-in stays on the phone and goes out once you are back online.',
    gajian: ['Payday,', 'done'],
    bulan: 'December',
    bersih: 'Net pay',
    slip: ['Base pay', '2 jobs', 'Advances'],
  },
}

const tanggal = (hari: number, lang: Locale) => (lang === 'id' ? `${hari} Des` : `Dec ${hari}`)

const Baris = ({ kata }: { kata: string[] }) =>
  kata.map((satu, i) => (
    <span key={satu} className="ruas">
      {i > 0 && ' '}
      {satu}
    </span>
  ))

/** The time in the size of the day; each figure on its own, because the ball knocks on them. */
const Jam = ({ jam }: { jam: string }) => (
  <p className="jam" data-angka="">
    <span className="hanya-suara">{jam}</span>
    {[...jam].map((huruf, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: the figures of a time have no other name
      <span key={i} aria-hidden="true">
        {huruf}
      </span>
    ))}
  </p>
)

export function HalamanCatatkerja({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka
      app={app}
      apps={apps}
      lang={lang}
      bar="kerja"
      ikon={
        <span className="bola-ikon bola-ikon-gajian">
          <Check />
        </span>
      }
    >
      <section className="babak masuk" id="layar-pertama" data-adegan="masuk" data-bar="kerja">
        <div className="lantai">
          <MerekHalaman slug="catatkerja" />
          <div data-jembatan="">
            <Jam jam="07.54" />
          </div>
          <h1>{t.judul}</h1>
          <div className="masuk-tombol">
            <TombolHalaman
              app={app}
              lang={lang}
              kelas="tombol-putih"
              ikonAkhir={<ArrowUpRight />}
            />
            <span className="kerja-tempat" role="img" aria-label={t.tempat}>
              <Globe />
              <Android />
              <Monitor />
            </span>
          </div>
          <Istirahat />
          <Telepon lang={lang} utama />
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>

      <section className="babak kasbon" data-adegan="kasbon" data-bar="kasbon">
        <div className="lantai">
          <h2>
            <Baris kata={t.kasbon} />
          </h2>
          <Istirahat />
          <div className="tiket" data-minggir="">
            <p className="sisa">
              <span>{t.sisa}</span>
              <b data-sisa="">{rupiah(KASBON.jumlah * KASBON.hari.length)}</b>
            </p>
            <ul>
              {KASBON.hari.map((hari) => (
                <li key={hari} data-potongan="">
                  <b>{tanggal(hari, lang)}</b>
                  <span>{rupiah(KASBON.jumlah)}</span>
                </li>
              ))}
            </ul>
          </div>
          <p>{t.dipotong}</p>
          <output className="hanya-suara" data-kabar="" />
        </div>
      </section>

      <section className="babak pulang" data-adegan="pulang" data-bar="pulang">
        <div className="lantai">
          <Istirahat />
        </div>
        {/* Over the ball: it goes down behind the line. */}
        <div className="depan">
          <Jam jam="17.02" />
          <div className="laut">
            <ul>
              {HARI.map(({ nama, dari, sampai }) => (
                <li
                  key={nama}
                  data-orang=""
                  data-minggir=""
                  data-dari={dari}
                  data-sampai={sampai}
                  style={gaya({ '--dari': (dari - 360) / 720, '--lama': (sampai - dari) / 720 })}
                >
                  <b>{nama}</b>
                  <span>
                    {jamKe(dari)} – {jamKe(sampai)}
                  </span>
                </li>
              ))}
            </ul>
            <p>{t.sinyal}</p>
          </div>
        </div>
      </section>

      <section className="babak gajian" data-adegan="gajian" data-bar="gajian">
        <div className="lantai">
          <div className="gajian-kata">
            <h2>
              <Baris kata={t.gajian} />
            </h2>
            <div className="masuk-tombol">
              <TombolHalaman app={app} lang={lang} kelas="tombol-ember" ikon={<ArrowUpRight />} />
              <TautanPrivasi lang={lang} kelas="tombol gajian-privasi" />
            </div>
          </div>
          <div className="slip" data-slip="" data-minggir="">
            <p className="slip-kepala">
              <b>Yoga Saputra</b>
              <span>{t.bulan}</span>
            </p>
            <p className="slip-bersih">
              {t.bersih}
              <b data-bersih="">{rupiah(SLIP.reduce((sum, satu) => sum + satu, 0))}</b>
            </p>
            <dl>
              {SLIP.map((jumlah, i) => (
                <div key={t.slip[i]} data-baris="">
                  <dt>{t.slip[i]}</dt>
                  <dd>{rupiah(jumlah)}</dd>
                </div>
              ))}
            </dl>
            <span className="cap" data-stasiun="">
              <Check />
            </span>
          </div>
          <div className="gajian-kaki">
            <Lanjut app={app} apps={apps} lang={lang} />
            <TautanPrivasi lang={lang} />
          </div>
        </div>
      </section>
    </Kerangka>
  )
}
