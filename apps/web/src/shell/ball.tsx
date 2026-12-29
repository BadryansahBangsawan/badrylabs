import { Hand } from './icons'

/**
 * The one ball of the site. `client/bola/engine.ts` owns it; without that script it stays hidden
 * and every scene shows the ball at rest on its own `data-stasiun` element instead.
 */
export function Ball() {
  return (
    <button type="button" id="bola" aria-label="Dorong bola">
      <span className="bola-badan">
        <span className="bola-label">
          <Hand />
          <span className="bola-kata">Dorong</span>
        </span>
      </span>
    </button>
  )
}
