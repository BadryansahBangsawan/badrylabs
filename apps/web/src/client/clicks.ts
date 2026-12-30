/** Counts a click on any link marked `data-app="<slug>"`. Import once from the client entry. */
function count(event: MouseEvent) {
  const link = (event.target as Element | null)?.closest<HTMLElement>('a[data-app]')
  if (!link) return
  const body = JSON.stringify({ type: 'click', path: location.pathname, app: link.dataset.app })
  navigator.sendBeacon('/api/visits', new Blob([body], { type: 'application/json' }))
}

document.addEventListener('click', count)
document.addEventListener('auxclick', count)
