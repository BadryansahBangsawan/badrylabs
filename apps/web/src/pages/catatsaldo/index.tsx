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
  id: { judul: 'Uangmu, kelihatan' },
  en: { judul: 'See where your money goes' },
}

export function HalamanCatatsaldo({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  return (
    <Kerangka app={app} apps={apps} lang={lang} bar="saldo">
      <section
        className="babak catatsaldo-mula"
        id="layar-pertama"
        data-adegan="catatsaldo-mula"
        data-bar="saldo"
        data-jembatan=""
      >
        <div className="lantai">
          <MerekHalaman slug="catatsaldo" />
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
