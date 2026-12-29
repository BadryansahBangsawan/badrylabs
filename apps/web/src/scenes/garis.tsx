import type { AppSlug, DayValue } from '@badrylabs/contract'
import { ProductLogo } from '../shell/logos'
import { Adegan, type Bahasa, gaya, Stasiun } from './bagian'
import { kurva, puncak, titik } from './garis-kurva'

const teks = {
  id: {
    hitung: 'perubahan',
    dalam: 'dalam',
    hari: 'hari',
    kini: 'Hari ini',
    baca: 'Geser untuk baca hari',
  },
  en: { hitung: 'changes', dalam: 'in', hari: 'days', kini: 'Today', baca: 'Slide to read a day' },
}

/** Real releases and starts, by the tags and first commit of each repository. */
const tanda: { date: string; app: Exclude<AppSlug, 'catatberkas'>; id: string; en: string }[] = [
  { date: '2026-12-02', app: 'catatkerja', id: '0.2.9', en: '0.2.9' },
  { date: '2026-12-09', app: 'pairdraw', id: '0.22.5', en: '0.22.5' },
  { date: '2026-12-22', app: 'awet', id: 'Awet dimulai', en: 'Awet started' },
]

const tulisHari = (date: string, lang: Bahasa) =>
  new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(date))

export function Garis({ changes, lang }: { changes: DayValue[]; lang: Bahasa }) {
  const hariIni = changes.at(-1)
  if (!hariIni) return null
  const t = teks[lang]
  const angka = new Intl.NumberFormat(lang === 'id' ? 'id-ID' : 'en-GB')
  const jumlah = changes.reduce((sum, hari) => sum + hari.value, 0)
  const tulisan = angka.format(jumlah)
  const list = titik(changes)
  const letak = tanda.map((satu) => changes.findIndex((hari) => hari.date === satu.date))
  const d = kurva(list)
  return (
    <Adegan nama="garis" id="garis">
      <h2 className="hitungan">
        <span
          className="jumlah"
          style={gaya({ '--muat': Math.min(1, 5.8 / tulisan.length).toFixed(2) })}
          data-jumlah={jumlah}
        >
          {tulisan}
        </span>{' '}
        <span className="satuan">
          {t.hitung}{' '}
          <span>
            {t.dalam} {changes.length} {t.hari}
          </span>
        </span>
      </h2>
      <div
        className="grafik"
        data-grafik
        data-nilai={changes.map((hari) => hari.value).join(' ')}
        data-mulai={changes[0]?.date}
      >
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="bawah-garis" d={`${d}V900H0Z`} data-isi-garis />
          <path className="tinta" d={d} fill="none" data-garis />
        </svg>
        {tanda.map((satu, ke) => {
          const i = letak[ke] ?? -1
          const di = list[i]
          if (!di) return null
          // A close neighbour on the right would touch the label, so this one stands higher.
          const naik = (letak[ke + 1] ?? Number.POSITIVE_INFINITY) - i < 8
          return (
            <div
              key={satu.date}
              className={`tanda${i > changes.length - 7 ? ' ke-kiri' : ''}${naik ? ' naik' : ''}`}
              data-tanda={satu.date}
              style={gaya({
                '--x': di.x / 1000,
                '--y': `${di.y}%`,
                '--atas': `${puncak(list, i, 4)}%`,
                '--atas-hp': `${puncak(list, i, 7)}%`,
              })}
            >
              <span className="tangkai" data-tangkai />
              <p>
                <ProductLogo slug={satu.app} />
                {satu[lang]}
              </p>
            </div>
          )
        })}
        <div className="kini" style={gaya({ '--y': `${list.at(-1)?.y ?? 0}%` })}>
          <input
            type="range"
            min="0"
            max={changes.length - 1}
            defaultValue={changes.length - 1}
            aria-label={t.baca}
            aria-valuetext={`${tulisHari(hariIni.date, lang)}: ${angka.format(hariIni.value)}`}
            data-baca-hari
          />
          <Stasiun nama="garis" />
          <p data-hari>{t.kini}</p>
        </div>
        <p className="hari-baca" data-baca aria-hidden="true" />
      </div>
    </Adegan>
  )
}
