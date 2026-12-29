import type { Locale } from '@badrylabs/contract'
import { words } from './words'

export function Terkirim({ locale, contact }: { locale: Locale; contact: string }) {
  const t = words[locale].sent
  return (
    <main className="side sent" lang={locale}>
      <div className="side-ball" data-bola>
        <svg className="sent-check" viewBox="0 0 132 132" aria-hidden>
          <path d="M22 66 49.5 93.5 110 33" pathLength={1} />
        </svg>
      </div>
      <div className="sent-words">
        <h1>
          {t.heading.map((part, index) => (
            <span key={part}>
              {index > 0 && ' '}
              {part}
            </span>
          ))}
        </h1>
        <p className="sent-reply">
          {t.reply} {contact}
        </p>
        <a className="side-button" href={words[locale].home}>
          {t.back}
        </a>
      </div>
    </main>
  )
}
