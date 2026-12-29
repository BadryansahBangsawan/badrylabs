import type { Locale } from '@badrylabs/contract'
import { Ball } from '../shell/ball'
import { ArrowIcon } from './icons'
import { words } from './words'

export function Hilang({ locale }: { locale: Locale }) {
  const t = words[locale].lost
  return (
    <main className="side lost" lang={locale}>
      {/* A scene of its own for the engine: the ball is the zero, see `client/adegan/hilang.ts`. */}
      <div className="lost-scene" data-adegan="hilang">
        <div className="lost-stage">
          <div className="lost-digits" aria-hidden>
            <span>4</span>
            <div className="side-ball" data-stasiun="hilang" />
            <span>4</span>
          </div>
        </div>
      </div>
      <Ball lang={locale} />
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
