import type { AppSlug, SiteApp, SiteSnapshot } from '@badrylabs/contract'
import type { CSSProperties, ReactNode } from 'react'
import { garis, isi, logo } from './ikon'

export type Bahasa = 'id' | 'en'

export interface PropAdegan {
  snapshot: SiteSnapshot
  lang: Bahasa
}

export type NamaIkon = keyof typeof garis | keyof typeof isi

/** CSS custom properties, which React's type does not know. */
export const gaya = (values: Record<`--${string}`, string | number>) => values as CSSProperties

/** Every icon once; `Ikon` only points at it. */
export function LembarIkon() {
  return (
    <svg className="lembar-ikon" width="0" height="0" aria-hidden="true">
      {Object.entries(garis).map(([nama, d]) => (
        <symbol key={nama} id={`i-${nama}`} viewBox="0 0 24 24">
          <path
            d={d}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </symbol>
      ))}
      {Object.entries(isi).map(([nama, d]) => (
        <symbol key={nama} id={`i-${nama}`} viewBox="0 0 24 24">
          <path d={d} fill="currentColor" fillRule="evenodd" />
        </symbol>
      ))}
    </svg>
  )
}

export function Ikon({ nama }: { nama: NamaIkon }) {
  return (
    <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
      <use href={`#i-${nama}`} />
    </svg>
  )
}

/** The real logo. `polos` leaves out the tile, for a section that already has its colour. */
export function Logo({ app, polos = false }: { app: keyof typeof logo; polos?: boolean }) {
  return (
    <svg className="logo" viewBox={polos ? '12 0 48 72' : '0 0 72 72'} aria-hidden="true">
      {logo[app]
        .slice(polos ? 1 : 0)
        .map((bagian) =>
          'stroke' in bagian ? (
            <path
              key={bagian.d}
              d={bagian.d}
              fill="none"
              stroke={bagian.stroke}
              strokeWidth={bagian.width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <path key={bagian.d} d={bagian.d} fill={bagian.fill} fillRule="evenodd" />
          ),
        )}
    </svg>
  )
}

export function Merek({ nama, children }: { nama: string; children: ReactNode }) {
  return (
    <p className="merek" data-merek>
      {children}
      {nama}
    </p>
  )
}

export function cariApp(snapshot: SiteSnapshot, slug: AppSlug): SiteApp | undefined {
  const app = snapshot.apps.find((satu) => satu.slug === slug)
  return app?.status === 'hidden' ? undefined : app
}

/** The published headline; the one of the scene while the title is still only the product's name. */
export function Judul({
  app,
  lang,
  nama,
  bawaan,
  panjang = 30,
}: {
  app: SiteApp
  lang: Bahasa
  nama: string
  bawaan: string
  /** Letters that fit at full size. */
  panjang?: number
}) {
  const teks = app.title[lang] === nama ? bawaan : app.title[lang]
  // Longer headlines shrink so that they keep the room of the drawn ones.
  const muat = Math.min(1, Math.sqrt(panjang / teks.length))
  return (
    <h2 className="judul" style={gaya({ '--muat': muat.toFixed(2) })}>
      {teks}
    </h2>
  )
}

/** A label that needs more than one line on a phone gets smaller letters. */
export const kelasTombol = (label: string, tambahan = '') =>
  ['tombol', tambahan, label.length > 24 && 'panjang'].filter(Boolean).join(' ')

const dibangun = { id: 'Lagi dibangun', en: 'In the works' }

/** A link once there is something to open, else the status in the same shape. */
export function TombolApp({ app, lang, ikon }: { app: SiteApp; lang: Bahasa; ikon: NamaIkon }) {
  if (app.status === 'building') {
    return (
      <p className="status">
        <Ikon nama="hammer" />
        {dibangun[lang]}
      </p>
    )
  }
  const kelas = kelasTombol(app.button[lang])
  const isiTombol = (
    <>
      <Ikon nama={ikon} />
      <span>{app.button[lang]}</span>
    </>
  )
  return app.link === null || app.status === 'soon' ? (
    <p className={kelas}>{isiTombol}</p>
  ) : (
    <a className={kelas} href={app.link}>
      {isiTombol}
    </a>
  )
}

export function TombolGitHub({ repo }: { repo: string }) {
  return (
    <a className="tombol terang" href={`https://github.com/BadryansahBangsawan/${repo}`}>
      <Ikon nama="github" />
      <span>GitHub</span>
    </a>
  )
}

/** AVIF with WebP behind it. All pictures of these scenes are below the first screen. */
export function Gambar({
  avif,
  webp,
  width,
  height,
  alt,
}: {
  avif: string
  webp: string
  width: number
  height: number
  alt: string
}) {
  return (
    <picture>
      <source srcSet={avif} type="image/avif" />
      <img src={webp} width={width} height={height} alt={alt} loading="lazy" decoding="async" />
    </picture>
  )
}

/** Where the ball rests. It stays empty: the engine puts the one ball here. */
export function Stasiun({ nama }: { nama: string }) {
  return <span className="stasiun" data-stasiun={nama} />
}
