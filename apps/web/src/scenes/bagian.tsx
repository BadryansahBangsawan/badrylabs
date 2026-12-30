import type { AppSlug, Locale, SiteApp } from '@badrylabs/contract'
import type { CSSProperties, ReactNode } from 'react'
import { localePath } from '../seo/pages'
import { langsungUnduh, TombolUnduh } from '../shell/unduhan'
import { garis, isi } from './ikon'

export type Bahasa = Locale

/** What the scene of a product gets. */
export interface PropProduk {
  app: SiteApp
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

/** The stage of a scene, with what lies on top of the ball in `atas`. */
export function Adegan({
  nama,
  id,
  atas,
  children,
}: {
  nama: string
  /** The address of the scene, `#id`. */
  id: string
  atas?: ReactNode
  children: ReactNode
}) {
  return (
    <section className={`adegan ${nama}`} id={id} data-adegan={nama} data-bar={nama}>
      <div className="panggung lembar">{children}</div>
      {atas && <div className="panggung lembar lembar-atas">{atas}</div>}
    </section>
  )
}

const halaman = { id: 'lihat halamannya', en: 'see its page' }

/** Logo and name of a product: the way to its page. */
export function Merek({
  nama,
  slug,
  lang,
  children,
}: {
  nama: string
  slug: AppSlug
  lang: Bahasa
  children: ReactNode
}) {
  return (
    <p className="merek" data-merek>
      <a href={localePath(`/${slug}`, lang)} aria-label={`${nama}, ${halaman[lang]}`}>
        {children}
        {nama}
        <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M5 12L19 12M12 5L19 12L12 19"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </a>
    </p>
  )
}

/** Longer headlines shrink so that they keep the room of the drawn ones. */
export const muat = (teks: string, panjang = 30) =>
  Math.min(1, Math.sqrt(panjang / teks.length)).toFixed(2)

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
  return (
    <h2 className="judul" style={gaya({ '--muat': muat(teks, panjang) })}>
      {teks}
    </h2>
  )
}

/** A label that needs more than one line on a phone gets smaller letters. */
export const kelasTombol = (label: string, warna = 'hitam') =>
  ['tombol', `tombol-${warna}`, label.length > 24 && 'tombol-panjang'].filter(Boolean).join(' ')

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
  if (langsungUnduh(app)) {
    return <TombolUnduh app={app} lang={lang} kelas={kelas} ikon={<Ikon nama={ikon} />} />
  }
  return app.link === null || app.status === 'soon' ? (
    <p className={kelas}>{isiTombol}</p>
  ) : (
    <a className={kelas} href={app.link} data-app={app.slug}>
      {isiTombol}
    </a>
  )
}

export function TombolGitHub({ repo }: { repo: string }) {
  return (
    <a className="tombol tombol-putih" href={`https://github.com/BadryansahBangsawan/${repo}`}>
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

/** Where the ball rests, one per scene. It stays empty: the engine puts the one ball here. */
export function Stasiun({ nama }: { nama: string }) {
  return <span className="stasiun" data-stasiun={nama} />
}
