import { Adegan, type Bahasa, Ikon, type NamaIkon, Stasiun } from './bagian'

const teks: Record<Bahasa, { ajak: [string, string]; beres: string; tahap: [string, string][] }> = {
  id: {
    ajak: ['Punya ide?', 'Geser'],
    beres: 'Beres',
    tahap: [
      ['Cerita', 'Ceritain kebutuhan usahamu.'],
      ['Lihat gambarnya', 'Kamu cek desainnya sebelum dibangun.'],
      ['Jalan', 'Dipakai beneran sama tim dan pelangganmu.'],
    ],
  },
  en: {
    ajak: ['Got an idea?', 'Slide'],
    beres: 'Done',
    tahap: [
      ['Tell me', 'What does your business need?'],
      ['See the drawings', 'You check the design before it gets built.'],
      ['Up and running', 'Used for real by your team and customers.'],
    ],
  },
}

const ikon: NamaIkon[] = ['message-circle', 'pencil-ruler', 'rocket']

/** Three radio buttons in one track: it slides by tap, arrow keys and without JavaScript. */
export function Sakelar({ lang }: { lang: Bahasa }) {
  const { ajak, beres, tahap } = teks[lang]
  return (
    <Adegan nama="sakelar" id="sakelar">
      <h2 className="judul" id="sakelar-judul">
        <span className="ajak">
          {ajak[0]} <span>{ajak[1]}</span>
        </span>
        <span className="beres">{beres}</span>
      </h2>
      <div className="jalur" role="radiogroup" aria-labelledby="sakelar-judul" data-jalur>
        <span className="alas" data-alas />
        <span className="banjir" data-banjir />
        <Stasiun nama="sakelar" />
        {tahap.map(([nama, isi], i) => (
          <div key={nama} className={`tahap ke-${i + 1}`} data-tahap={i + 1}>
            <label className="titik">
              <input
                type="radio"
                name="tahap"
                value={i + 1}
                defaultChecked={i === 1}
                aria-labelledby={`tahap-${i + 1}`}
                aria-describedby={`tahap-${i + 1}-isi`}
              />
              <Ikon nama={ikon[i] ?? 'rocket'} />
            </label>
            <div className="arti">
              <h3 id={`tahap-${i + 1}`}>{nama}</h3>
              <p id={`tahap-${i + 1}-isi`}>{isi}</p>
            </div>
          </div>
        ))}
      </div>
    </Adegan>
  )
}
