/** The panel that hangs from the notch, with the page "monitor" open: five vessels and their levels. */
import type { Locale } from '@badrylabs/contract'
import { BEJANA, permukaan, sinus, UKURAN } from './isi'

/** Icons of the pages of the panel, Lucide as in the app. */
const HALAMAN = [
  'M12 8V4H8M6 8H18A2 2 0 0 1 20 10V18A2 2 0 0 1 18 20H6A2 2 0 0 1 4 18V10A2 2 0 0 1 6 8ZM2 14H4M20 14H22M15 13V15M9 13V15',
  'M12 14L16 10M3.34 19A10 10 0 1 1 20.66 19',
  'M10 10V14M22 14V10M6 10V14M4 6H16A2 2 0 0 1 18 8V16A2 2 0 0 1 16 18H4A2 2 0 0 1 2 16V8A2 2 0 0 1 4 6Z',
  'M4 4H20A2 2 0 0 1 22 6V18A2 2 0 0 1 20 20H4A2 2 0 0 1 2 18V6A2 2 0 0 1 4 4ZM14 4V8M18 4V8M2 8H22',
  'M9 18V5L21 3V16M9 18A3 3 0 1 1 3 18A3 3 0 1 1 9 18M21 16A3 3 0 1 1 15 16A3 3 0 1 1 21 16',
  'M4 3H9A1 1 0 0 1 10 4V9A1 1 0 0 1 9 10H4A1 1 0 0 1 3 9V4A1 1 0 0 1 4 3ZM15 3H20A1 1 0 0 1 21 4V9A1 1 0 0 1 20 10H15A1 1 0 0 1 14 9V4A1 1 0 0 1 15 3ZM15 14H20A1 1 0 0 1 21 15V20A1 1 0 0 1 20 21H15A1 1 0 0 1 14 20V15A1 1 0 0 1 15 14ZM4 14H9A1 1 0 0 1 10 15V20A1 1 0 0 1 9 21H4A1 1 0 0 1 3 20V15A1 1 0 0 1 4 14Z',
  'M14 17H5M19 7H10M20 17A3 3 0 1 1 14 17A3 3 0 1 1 20 17M10 7A3 3 0 1 1 4 7A3 3 0 1 1 10 7',
]

/** The still wave of the app, wider than the vessel so that it can slosh. */
const OMBAK = `${sinus(-50, 0, 50, 1.65, 4)}V140H-50Z`

function Bejana({ id, tinggi }: Pick<(typeof UKURAN)[number], 'id' | 'tinggi'>) {
  const { badan, garis, titik } = BEJANA[id]
  const y = permukaan(tinggi)
  const isi = (
    <>
      <path
        d={garis}
        fill="none"
        stroke="currentColor"
        strokeWidth="5.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {titik && <path d={titik} fill="currentColor" />}
    </>
  )
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" data-bejana={tinggi}>
      <clipPath id={`badan-${id}`}>
        <path d={badan} />
      </clipPath>
      <clipPath id={`basah-${id}`}>
        <rect x="-2" y={y} width="104" height="140" data-basah="" />
      </clipPath>
      <path className="gelas" d={badan} />
      <g className="kering">{isi}</g>
      <g clipPath={`url(#badan-${id})`}>
        <path
          className={tinggi > 0.9 ? 'isi isi-penuh' : 'isi'}
          d={OMBAK}
          transform={`translate(0 ${y})`}
          data-isi=""
        />
      </g>
      <g className="basah" clipPath={`url(#basah-${id})`}>
        {isi}
      </g>
    </svg>
  )
}

export function Pulau({ lang }: { lang: Locale }) {
  return (
    <div className="pulau">
      <svg className="pasir" viewBox="0 0 1440 470" preserveAspectRatio="none" aria-hidden="true">
        <path d={`${sinus(0, 431, 720, 34, 2)}V470H0Z`} />
      </svg>
      <div className="panel" data-panel="" data-minggir="">
        <div className="panel-atas" aria-hidden="true">
          {HALAMAN.map((d, i) => (
            <svg
              key={d}
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={i === 1 ? 'kini' : undefined}
            >
              <path
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ))}
        </div>
        <ul>
          {UKURAN.map(({ id, tinggi, nilai, nama }) => (
            <li key={id}>
              <Bejana id={id} tinggi={tinggi} />
              <b>{nilai[lang]}</b> <span>{nama[lang]}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
