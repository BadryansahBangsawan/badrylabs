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
  id: { judul: 'KTP sampai F4, kefoto rapi' },
  en: { judul: 'ID card to F4, neatly scanned' },
}

export function HalamanCatatberkas({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka app={app} apps={apps} lang={lang} bar="berkas">
      <section
        className="babak catatberkas-mula"
        id="layar-pertama"
        data-adegan="catatberkas-mula"
        data-bar="berkas"
        data-jembatan=""
      >
        <div className="lantai">
          <MerekHalaman slug="catatberkas" />
          <h1>{t.judul}</h1>
          <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="hammer" />} />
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
