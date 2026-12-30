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
  id: { judul: 'Mac awet' },
  en: { judul: 'A Mac that lasts' },
}

export function HalamanAwet({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka app={app} apps={apps} lang={lang} bar="awet">
      <section
        className="babak awet-mula"
        id="layar-pertama"
        data-adegan="awet-mula"
        data-bar="awet"
        data-jembatan=""
      >
        <div className="lantai">
          <MerekHalaman slug="awet" polos />
          <h1>{t.judul}</h1>
          <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="apple" />} />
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
