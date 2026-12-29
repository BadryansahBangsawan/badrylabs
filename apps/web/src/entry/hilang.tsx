import type { Locale } from '@badrylabs/contract'
import { ArrowIcon } from './icons'
import { words } from './words'

export function Hilang({ locale }: { locale: Locale }) {
  const t = words[locale].lost
  return (
    <main className="side lost" lang={locale}>
      <div className="lost-digits" aria-hidden>
        <span>4</span>
        <div className="side-ball" data-bola />
        <span>4</span>
      </div>
      <div className="lost-foot">
        <h1>
          {t.heading.map((part, index) => (
            <span key={part}>
              {index > 0 && ' '}
              {part}
            </span>
          ))}
        </h1>
        <a className="side-button" href={words[locale].home}>
          {t.back}
          <ArrowIcon />
        </a>
      </div>
    </main>
  )
}
