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
  id: { judul: 'Satu kanvas, dua kursor' },
  en: { judul: 'One canvas, two cursors' },
}

export function HalamanPairdraw({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka app={app} apps={apps} lang={lang} bar="pairdraw">
      <section
        className="babak pairdraw-mula"
        id="layar-pertama"
        data-adegan="pairdraw-mula"
        data-bar="pairdraw"
        data-jembatan=""
      >
        <div className="lantai">
          <MerekHalaman slug="pairdraw" polos />
          <h1>{t.judul}</h1>
          <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="download" />} />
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
