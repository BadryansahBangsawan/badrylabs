import type { AppSlug, Locale } from '@badrylabs/contract'
import { talkPath } from '../entry/words'
import { localePath } from '../seo/pages'
import { ProductLogo, SmallB } from './logos'

const NAMES: Record<AppSlug, string> = {
  catatkerja: 'CatatKerja',
  catatsaldo: 'CatatSaldo',
  catatberkas: 'CatatBerkas',
  pairdraw: 'Pairdraw',
  awet: 'Awet',
}

const text = {
  id: { top: 'badry.labs, ke atas', apps: 'Aplikasi', talk: 'Ngobrol' },
  en: { top: 'badry.labs, to the top', apps: 'Apps', talk: 'Say hello' },
}

/** `client/top-bar.ts` sets `data-bar` to the world under the bar and moves the marker. */
export function TopBar({ apps, lang }: { apps: AppSlug[]; lang: Locale }) {
  const t = text[lang]
  return (
    <header className="bar" data-bar="gelap">
      <a className="bar-merek" href={localePath('/', lang)} aria-label={t.top}>
        <SmallB />
        <span>badry.labs</span>
      </a>
      <nav className="bar-aplikasi" aria-label={t.apps}>
        <span className="bar-penanda" data-penanda="" />
        {apps.map((slug) => (
          <a key={slug} href={`#${slug}`} aria-label={NAMES[slug]} title={NAMES[slug]}>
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
