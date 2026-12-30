import type { Locale } from '@badrylabs/contract'
import type { ReactNode } from 'react'
import { Ikon } from '../scenes/bagian'
import { Hand } from './icons'

const text = {
  id: { name: 'Dorong bola', push: 'Dorong' },
  en: { name: 'Push the ball', push: 'Push' },
}

/**
 * The one ball of the site. `client/bola/engine.ts` owns it; without that script it stays hidden
 * and every scene shows the ball at rest on its own `data-stasiun` element instead. `data-di` names
 * the scene it is in, and the styles show the icon it carries there: those of the home page, or `ikon`.
 */
export function Ball({ lang, ikon }: { lang: Locale; ikon?: ReactNode }) {
  const { name, push } = text[lang]
  return (
    <button type="button" id="bola" aria-label={name}>
      <span className="bola-badan">
        <span className="bola-label">
          <Hand />
          <span className="bola-kata">{push}</span>
        </span>
        {ikon}
      </span>
    </button>
  )
}

/** What the ball carries on the home page. */
export const IkonBeranda = () => (
  <>
    <span className="bola-ikon bola-ikon-awet">
      <Ikon nama="chevrons-up-down" />
    </span>
    <span className="bola-ikon bola-ikon-1">
      <Ikon nama="message-circle" />
    </span>
    <span className="bola-ikon bola-ikon-2">
      <Ikon nama="pencil-ruler" />
    </span>
    <span className="bola-ikon bola-ikon-3">
      <Ikon nama="rocket" />
    </span>
  </>
)
