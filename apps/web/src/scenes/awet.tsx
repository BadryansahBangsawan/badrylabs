import {
  cariApp,
  Ikon,
  Judul,
  Logo,
  Merek,
  type NamaIkon,
  type PropAdegan,
  Stasiun,
  TombolApp,
  TombolGitHub,
} from './bagian'

const teks = {
  id: {
    judul: 'Batas ngecas, kamu yang tarik',
    batas: 'Tarik batas ngecas',
    isi: ['Disk dikuras', 'App dicopot tuntas', 'SSD dirawat'],
  },
  en: {
    judul: 'You pull the charge limit',
    batas: 'Pull the charge limit',
    isi: ['Disk cleaned out', 'Apps fully removed', 'SSD looked after'],
  },
}

const ikon: NamaIkon[] = ['brush-cleaning', 'trash-2', 'hard-drive']

export function Awet({ snapshot, lang }: PropAdegan) {
  const app = cariApp(snapshot, 'awet')
  if (!app) return null
  const t = teks[lang]
  return (
    <section className="adegan awet" id="awet" data-adegan="awet">
      <span className="angka" data-angka="atas" aria-hidden="true">
        80
      </span>
      <div className="air" data-air aria-hidden="true">
        <svg viewBox="0 0 1440 28" preserveAspectRatio="none" aria-hidden="true" data-ombak>
          <path
            d="M0 14C240 -8 420 34 720 14C1020 -6 1200 34 1440 14V28H0Z"
            fill="currentColor"
            data-permukaan
          />
        </svg>
        <span className="badan" />
        <span className="dalam">
          <span className="angka" data-angka="bawah">
            80
          </span>
        </span>
      </div>
      <span className="tali" data-tali />
      <div className="teks">
        <Merek nama="Awet">
          <Logo app="awet" polos />
        </Merek>
        <Judul app={app} lang={lang} nama="Awet" bawaan={t.judul} />
      </div>
      <div className="batas">
        <input
          type="range"
          min="50"
          max="100"
          step="5"
          defaultValue="80"
          aria-label={t.batas}
          aria-valuetext="80%"
          data-batas
        />
        <Stasiun nama="awet" />
        <Ikon nama="chevrons-up-down" />
      </div>
      <div className="bawah">
        <ul>
          {t.isi.map((satu, i) => (
            <li key={satu}>
              <Ikon nama={ikon[i] ?? 'hard-drive'} />
              {satu}
            </li>
          ))}
        </ul>
        <div className="tombol-baris">
          <TombolApp app={app} lang={lang} ikon="apple" />
          <TombolGitHub repo="Awet" />
        </div>
      </div>
    </section>
  )
}
