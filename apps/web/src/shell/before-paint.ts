/**
 * Runs before the first paint: allows motion, sets the opening pose once per visit, and carries the
 * ball into and out of the `ngobrol` page. A page change can only be dressed from here, because the
 * browser asks before any module runs. The classes are described in `styles/app.css`. It is the one
 * inline script of the site, so the content security policy names its hash, see `server/security.ts`.
 */
export const beforePaint = `(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const root = document.documentElement
  const page = root.classList
  page.add('gerak', 'siaga')
  const talk = /^\\/(en\\/)?ngobrol\\/?$/
  const place = (query) => {
    const box = document.querySelector(query)?.getBoundingClientRect()
    return box?.width ? [box.x + box.width / 2, box.y + box.height / 2, box.width / 2] : null
  }
  addEventListener('pageswap', () => {
    try {
      sessionStorage.setItem('dari', location.pathname)
      if (talk.test(location.pathname)) return
      sessionStorage.setItem('bola', JSON.stringify(place('#bola') ?? place('.bar-ngobrol')))
    } catch {}
  })
  addEventListener('pagereveal', ({ viewTransition }) => {
    if (!viewTransition) return
    try {
      const [came, here] = [sessionStorage.getItem('dari'), location.pathname].map((at) => talk.test(at))
      if (came === here) return
      const left = JSON.parse(sessionStorage.getItem('bola'))
      const spot = here ? left : (place('#bola') ?? place('.sent .side-ball') ?? left)
      if (!spot) return
      const [x, y, r] = spot
      const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
      const values = { x, y, r, jauh: far }
      for (const name in values) root.style.setProperty('--ganti-' + name, values[name] + 'px')
      const way = here ? 'tumbuh' : 'susut'
      page.add(way)
      viewTransition.finished.finally(() => page.remove(way))
    } catch {}
  })
  try {
    if (!/^\\/(en\\/?)?$/.test(location.pathname) || location.hash || sessionStorage.getItem('buka')) return
    sessionStorage.setItem('buka', '1')
    page.add('buka')
  } catch {}
})()`
