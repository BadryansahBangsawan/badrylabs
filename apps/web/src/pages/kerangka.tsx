/** The parts the product pages share: the frame with bar and ball, icons, buttons, the way on. */
import type { AppSlug, Locale, SiteApp } from '@badrylabs/contract'
import type { ReactNode } from 'react'
import { talkPath } from '../entry/words'
import type { NamaIkon } from '../scenes/bagian'
import { garis, isi } from '../scenes/ikon'
import { localePath } from '../seo/pages'
import { Ball } from '../shell/ball'
import { ProductLogo } from '../shell/logos'
import { NAMES, TopBar } from '../shell/top-bar'
import { langsungUnduh, TombolUnduh } from '../shell/unduhan'
import type { PropHalaman } from './data'

/** An icon of `scenes/ikon.ts`, drawn where it stands: a page has few, so it needs no sprite. */
export function Gambar({ nama }: { nama: NamaIkon }) {
  return (
    <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
      {nama in isi ? (
        <path d={isi[nama as keyof typeof isi]} fill="currentColor" fillRule="evenodd" />
      ) : (
        <Goresan d={garis[nama as keyof typeof garis]} />
      )}
    </svg>
  )
}

/** The outline of an icon that only one page has. */
export const Goresan = ({ d }: { d: string }) => (
  <path
    d={d}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
)

export const PANAH = 'M5 12L19 12M12 5L19 12L12 19'

/**
 * The frame of a product page: the bar with this product marked and the one ball. `ikon` is what
 * the ball carries in some scenes, each as `<span className="bola-ikon bola-ikon-<adegan>">`; the
 * page's own CSS shows it with `#bola[data-di="<adegan>"] .bola-ikon-<adegan> { opacity: 1 }`.
 */
export function Kerangka({
  app,
  apps,
  lang,
  bar,
  ikon,
  children,
}: Pick<PropHalaman, 'app' | 'apps' | 'lang'> & {
  /** World of the first screen, see `.bar[data-bar]`. */
  bar: string
  ikon?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      <TopBar apps={apps.map(({ slug }) => slug)} lang={lang} kini={app.slug} bar={bar} />
      <main className={`halaman halaman-${app.slug}`} data-halaman={app.slug}>
        <Ball lang={lang} ikon={ikon} />
        {children}
      </main>
    </>
  )
}

/** Name and logo at the top of the first screen. */
export function MerekHalaman({
  slug,
  polos,
  children,
}: {
  slug: AppSlug
  /** The bare mark, for a page in the product's own colour. */
  polos?: boolean
  /** Another drawing of the logo. */
  children?: ReactNode
}) {
  return (
    <p className="merek">
      {children ?? <ProductLogo slug={slug} polos={polos} />}
      {NAMES[slug]}
    </p>
  )
}

/** The button of the app with the words of the snapshot: a link once there is something to open. */
export function TombolHalaman({
  app,
  lang,
  kelas = 'tombol-hitam',
  ikon,
  ikonAkhir,
}: {
  app: SiteApp
  lang: Locale
  kelas?: string
  ikon?: ReactNode
  ikonAkhir?: ReactNode
}) {
  const label = app.button[lang]
  const semua = ['tombol', kelas, label.length > 24 && 'tombol-panjang'].filter(Boolean).join(' ')
  const isiTombol = (
    <>
      {ikon}
      <span>{label}</span>
      {ikonAkhir}
    </>
  )
  if (langsungUnduh(app)) return <TombolUnduh app={app} lang={lang} kelas={semua} ikon={ikon} />
  return app.link && app.status === 'shown' ? (
    <a className={semua} href={app.link} data-app={app.slug}>
      {isiTombol}
    </a>
  ) : (
    <p className={semua}>{isiTombol}</p>
  )
}

const kata = {
  id: { privasi: 'Privasi', ngobrol: 'Ngobrol', lanjut: 'Lanjut ke' },
  en: { privasi: 'Privacy', ngobrol: 'Say hello', lanjut: 'Next:' },
}

export function TautanPrivasi({ lang, kelas }: { lang: Locale; kelas?: string }) {
  return (
    <a className={kelas ?? 'tautan'} href={localePath('/privasi', lang)}>
      {kata[lang].privasi}
    </a>
  )
}

export function TautanNgobrol({ lang, kelas }: { lang: Locale; kelas?: string }) {
  return (
    <a className={kelas ?? 'tautan'} href={talkPath[lang]}>
      {kata[lang].ngobrol}
    </a>
  )
}

/** The product after this one in the order of the site, the first one after the last. */
export function berikutnya(apps: SiteApp[], slug: AppSlug): AppSlug | undefined {
  const next = apps[(apps.findIndex((app) => app.slug === slug) + 1) % apps.length]
  return next && next.slug !== slug ? next.slug : undefined
}

/** The way to the next product. Its colours are `--lanjut` and `--lanjut-ink` of the page. */
export function Lanjut({ app, apps, lang }: Pick<PropHalaman, 'app' | 'apps' | 'lang'>) {
  const slug = berikutnya(apps, app.slug)
  if (!slug) return null
  return (
    <a className="lanjut" href={localePath(`/${slug}`, lang)}>
      <ProductLogo slug={slug} />
      <span>
        <span className="hanya-suara">{kata[lang].lanjut} </span>
        {NAMES[slug]}
      </span>
      <svg className="ikon" viewBox="0 0 24 24" aria-hidden="true">
        <Goresan d={PANAH} />
      </svg>
    </a>
  )
}

/** Where the ball rests in a scene of a product page, one per scene. */
export const Istirahat = ({ kelas }: { kelas?: string }) => (
  <span className={kelas} data-stasiun="" />
)
