import type { AppSlug, Locale } from '@badrylabs/contract'
import { talkPath } from '../entry/words'
import { localePath } from '../seo/pages'
import { ProductLogo, SmallB } from './logos'

export const NAMES: Record<AppSlug, string> = {
  catatkerja: 'CatatKerja',
  catatsaldo: 'CatatSaldo',
  catatberkas: 'CatatBerkas',
  pairdraw: 'Pairdraw',
  awet: 'Awet',
}

const text = {
  id: {
    top: 'badry.labs, ke atas',
    home: 'badry.labs, ke beranda',
    apps: 'Aplikasi',
    talk: 'Ngobrol',
  },
  en: { top: 'badry.labs, to the top', home: 'badry.labs, home', apps: 'Apps', talk: 'Say hello' },
}

/**
 * `client/top-bar.ts` sets `data-bar` to the world under the bar and moves the marker. On the page
 * of a product (`kini`) the logos lead to the other pages and the marker stays.
 */
export function TopBar({
  apps,
  lang,
  kini,
  bar = 'gelap',
}: {
  apps: AppSlug[]
  lang: Locale
  kini?: AppSlug
  bar?: string
}) {
  const t = text[lang]
  const tempat = kini && {
    opacity: 1,
    transform: `translateX(${apps.indexOf(kini) * 48}px)`,
  }
  return (
    <header className="bar" data-bar={bar}>
      <a className="bar-merek" href={localePath('/', lang)} aria-label={kini ? t.home : t.top}>
        <SmallB />
        <span>badry.labs</span>
      </a>
      <nav className="bar-aplikasi" aria-label={t.apps}>
        <span className="bar-penanda" data-penanda="" style={tempat} />
        {apps.map((slug) => (
          <a
            key={slug}
            href={kini ? localePath(`/${slug}`, lang) : `#${slug}`}
            aria-label={NAMES[slug]}
            title={NAMES[slug]}
            aria-current={slug === kini ? 'page' : undefined}
          >
            <ProductLogo slug={slug} />
          </a>
        ))}
      </nav>
      <a className="bar-ngobrol" href={talkPath[lang]}>
        {t.talk}
      </a>
    </header>
  )
}
