import { createElement } from 'react'
import { langsungUnduh, unduh } from '../../shell/unduhan'
import type { PropHalaman } from '../data'
import {
  Gambar,
  Goresan,
  Istirahat,
  Kerangka,
  Lanjut,
  MerekHalaman,
  TautanPrivasi,
  TombolHalaman,
} from '../kerangka'
import jendela from './jendela.webp'
import jendelaKecil from './jendela-1000.avif'
import jendelaBesar from './jendela-1800.avif'
import { FORMAT, teks } from './kata'
import { BIDANG, jalur, lengkung } from './kurva'
import { bentuk, LAYAR, TAHAP } from './layar'

const UNDUHAN = [
  ['mac', 'Mac Apple Silicon'],
  ['mac-intel', 'Mac Intel'],
  ['windows', 'Windows'],
  ['linux', 'Linux'],
] as const

/** The arrow of the send button, "arrow-up" in the drawing. */
const NAIK = 'M12 19L12 5M5 12L12 5L19 12'

export function HalamanPairdraw({ app, apps, lang }: PropHalaman) {
  const t = teks[lang]
  const [pertama] = LAYAR[lang]
  const naik = (
    <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
      <Goresan d={NAIK} />
    </svg>
  )
  const tombol = (
    <div className="tombol-baris">
      <TombolHalaman app={app} lang={lang} ikon={<Gambar nama="download" />} />
      <a className="tombol tombol-putih" href="https://github.com/BadryansahBangsawan/pairdraw">
        <Gambar nama="github" />
        <span>GitHub</span>
      </a>
    </div>
  )
  return (
    <Kerangka
      app={app}
      apps={apps}
      lang={lang}
      bar="pairdraw"
      ikon={<span className="bola-ikon bola-ikon-pairdraw-agen">{naik}</span>}
    >
      <section
        className="babak pairdraw-mula"
        id="layar-pertama"
        data-adegan="pairdraw-mula"
        data-bar="pairdraw"
      >
        <div className="lantai">
          <MerekHalaman slug="pairdraw" polos />
          <h1>{t.judul}</h1>
          {tombol}
          <div className="jendela" data-jembatan="" data-jendela="">
            <picture>
              <source
                srcSet={`${jendelaKecil} 1000w, ${jendelaBesar} 1800w`}
                sizes="(min-width: 900px) 64vw, 158vw"
                type="image/avif"
              />
              <img
                src={jendela}
                width="1000"
                height="625"
                alt={t.gambar}
                draggable={false}
                fetchPriority="high"
              />
            </picture>
          </div>
          <div className="bingkai-baru" data-bingkai="" hidden>
            <i />
            <b />
            <i />
            <i />
            <b />
            <span data-ukuran="" />
          </div>
          <button type="button" data-stasiun="" aria-label={t.tarik} />
          <Kursor nama="kamu" label={t.kamu} />
          <Kursor nama="agen" label={t.agen} />
          <p className="hanya-suara" aria-live="polite" data-kabar="" />
        </div>
      </section>

      <section
        className="babak pairdraw-berkas"
        data-adegan="pairdraw-berkas"
        data-bar="pairdraw-berkas"
      >
        <div className="lantai">
          <p className="berkas-besar">
            <span className="hanya-suara">.fig</span>
            <span className="huruf" data-huruf="" aria-hidden="true">
              <span>f</span>
              <span>i</span>
              <span>g</span>
            </span>
          </p>
          <h2 data-kata="">{t.berkas}</h2>
          <fieldset className="format">
            <legend className="hanya-suara">{t.format}</legend>
            {FORMAT.slice(1).map((nama) => (
              <button key={nama} type="button" data-format={nama} aria-pressed="false">
                .{nama}
              </button>
            ))}
          </fieldset>
          <Istirahat />
          <p className="hanya-suara" aria-live="polite" data-kabar="" />
        </div>
      </section>

      <section className="babak pairdraw-agen" data-adegan="pairdraw-agen" data-bar="pairdraw-agen">
        <div className="lantai">
          <h2>{t.ketik}</h2>
          <div className="kotak">
            <input
              type="text"
              defaultValue={pertama?.perintah}
              maxLength={60}
              aria-label={t.perintah}
              enterKeyHint="send"
              autoComplete="off"
              spellCheck={false}
              data-baris=""
            />
            <button type="button" data-stasiun="" aria-label={`${t.kirim}: ${pertama?.perintah}`}>
              {naik}
            </button>
          </div>
          <p className="ajak">{t.agenLain}</p>
          <fieldset className="pilihan">
            <legend className="hanya-suara">{t.lain}</legend>
            {LAYAR[lang].map(({ nama, perintah }, i) => (
              <button
                key={nama}
                type="button"
                data-pilih={perintah}
                aria-pressed={i === 0}
                aria-label={perintah}
              >
                {nama}
              </button>
            ))}
          </fieldset>
          <div className="tiga" data-tiga="">
            {TAHAP.map((tahap) => (
              <svg
                key={tahap}
                className={`layar layar-${tahap}`}
                viewBox="0 0 250 480"
                aria-hidden="true"
                data-tahap={tahap}
              >
                <rect className="kertas" x="1" y="1" width="248" height="478" rx="31" />
                {pertama?.bagian.map((bagian, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the parts never change their order
                  <g key={i} data-bagian="">
                    {bentuk(bagian, tahap).map(({ tag, attr, isi }) =>
                      createElement(tag, { key: tag, ...attr }, isi),
                    )}
                  </g>
                ))}
              </svg>
            ))}
            <Kursor nama="claude" label="Claude Code" />
            <Kursor nama="codex" label="Codex" />
          </div>
          <p className="hanya-suara" aria-live="polite" data-kabar="" />
        </div>
      </section>

      <section className="babak pairdraw-akhir" data-adegan="pairdraw-akhir" data-bar="pairdraw">
        <div className="lantai">
          <h2>{t.gratis}</h2>
          {tombol}
          {langsungUnduh(app) && (
            <div className="syarat">
              {(['mac', 'windows', 'linux'] as const).map((sistem) => (
                <p key={sistem} className={`untuk-${sistem}`}>
                  {t.syarat[sistem]}
                </p>
              ))}
              <ul aria-label={t.unduhan}>
                {UNDUHAN.map(([sistem, nama]) => (
                  <li key={sistem}>
                    <a className="tautan" href={unduh(sistem)} rel="nofollow" data-app="pairdraw">
                      {nama}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="kaki">
            <Lanjut app={app} apps={apps} lang={lang} />
            <TautanPrivasi lang={lang} />
          </div>
          {(['laptop', 'hp'] as const).map((nama) => {
            const bidang = BIDANG[nama]
            return (
              <svg
                key={nama}
                className={`bidang bidang-${nama}`}
                viewBox={`0 0 ${bidang.lebar} ${bidang.tinggi}`}
                aria-hidden="true"
                data-bidang={nama}
              >
                <path
                  d={jalur(lengkung(bidang, bidang.bola))}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={bidang.tebal}
                  strokeLinecap="round"
                />
                <g className="handel">
                  <line />
                  <line />
                  <rect />
                  <rect />
                </g>
              </svg>
            )
          })}
          <button type="button" data-stasiun="" aria-label={t.ujung} />
          <span className="cincin" data-cincin="" aria-hidden="true">
            <svg aria-hidden="true">
              <circle cx="50%" cy="50%" />
            </svg>
            <span data-xy="" />
          </span>
        </div>
      </section>
    </Kerangka>
  )
}

const PANAH = {
  utama: 'M3 3L31 13.5L18.5 18.5L12.5 31Z',
  kecil: 'M0 0L28 11L15 16L9 30L0 0Z',
}

function Kursor({ nama, label }: { nama: 'kamu' | 'agen' | 'claude' | 'codex'; label: string }) {
  const utama = nama === 'kamu' || nama === 'agen'
  return (
    <span className={`penunjuk penunjuk-${nama}`} data-kursor={nama} aria-hidden="true">
      <svg viewBox={utama ? '0 0 34 36' : '0 0 28 30'} aria-hidden="true">
        <path d={utama ? PANAH.utama : PANAH.kecil} fill="currentColor" />
      </svg>
      <span>{label}</span>
    </span>
  )
}
