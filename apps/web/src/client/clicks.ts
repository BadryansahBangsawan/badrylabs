import { clickOf } from './click-of'

/** Counts a click on a link to an app or to its code. Import once from the client entry. */
function count(event: MouseEvent) {
  const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]')
  const click = link && clickOf(link.href, link.dataset.app)
  if (!click) return
  const body = JSON.stringify({ type: 'click', path: location.pathname, ...click })
  navigator.sendBeacon('/api/visits', new Blob([body], { type: 'application/json' }))
}

document.addEventListener('click', count)
document.addEventListener('auxclick', count)
