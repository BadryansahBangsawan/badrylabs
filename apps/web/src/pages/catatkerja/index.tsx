import type { PropHalaman } from '../data'
import {
  Gambar,
  Istirahat,
  Kerangka,
  Lanjut,
  MerekHalaman,
  TautanPrivasi,
  TombolHalaman,
} from '../kerangka'

const teks = {
  id: { judul: 'Selfie, langsung masuk' },
  en: { judul: 'Selfie, clocked in' },
}

export function HalamanCatatkerja({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka app={app} apps={apps} lang={lang} bar="kerja">
      <section
        className="babak catatkerja-mula"
        id="layar-pertama"
        data-adegan="catatkerja-mula"
        data-bar="kerja"
        data-jembatan=""
      >
        <div className="lantai">
          <MerekHalaman slug="catatkerja" />
          <h1>{t.judul}</h1>
          <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="googleplay" />} />
          <div className="kaki">
            <Lanjut app={app} apps={apps} lang={lang} />
            <TautanPrivasi lang={lang} />
          </div>
          <Istirahat />
        </div>
      </section>
    </Kerangka>
  )
}
