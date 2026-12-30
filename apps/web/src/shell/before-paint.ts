import { AppSlug } from '@badrylabs/contract'

/**
 * Runs before the first paint: names the system for the download of Pairdraw, allows motion, sets the opening pose once per visit, and carries the
 * ball into and out of the `ngobrol` page. Between the home page and the page of a product it names
 * the pair, `ke-<slug>`, and `styles/jembatan/<slug>.css` says what grows into what; `datang` is a
 * page whose engine was not running yet when the change began. A page change can only be dressed
 * from here, because the browser asks before any module runs. The classes are described in
 * `styles/app.css`. It is the one inline script of the site, so the content security policy names
 * its hash, see `server/security.ts`.
 */
export const beforePaint = `(() => {
  const agent = navigator.userAgent
  // Android calls itself Linux as well.
  const system = /Android/.test(agent) ? null : /Windows|Linux/.exec(agent)
  if (system) document.documentElement.classList.add('di-' + system[0].toLowerCase())
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const root = document.documentElement
  const page = root.classList
  page.add('gerak', 'siaga')
  const talk = /^\\/(en\\/)?ngobrol\\/?$/
  const product = (path) => /^\\/(?:en\\/)?(${AppSlug.options.join('|')})\\/?$/.exec(path)?.[1]
  const home = (path) => /^\\/(en\\/?)?$/.test(path)
  const unbridge = () => page.remove(...[...page].filter((name) => /^(jembatan$|datang$|ke-)/.test(name)))
  const bridge = (here, there, change) => {
    const slug = product(here) ?? product(there)
    if (!slug || talk.test(here) || talk.test(there)) return
    page.add('jembatan')
    if (!page.contains('hidup')) page.add('datang')
    if (home(here) || home(there)) page.add('ke-' + slug)
    change.finished.finally(unbridge)
  }
  const place = (query) => {
    const box = document.querySelector(query)?.getBoundingClientRect()
    return box?.width ? [box.x + box.width / 2, box.y + box.height / 2, box.width / 2] : null
  }
  addEventListener('pageswap', ({ viewTransition, activation }) => {
    try {
      const next = activation?.entry?.url
      if (viewTransition && next) bridge(location.pathname, new URL(next).pathname, viewTransition)
      sessionStorage.setItem('dari', location.pathname)
      if (talk.test(location.pathname)) return
      sessionStorage.setItem('bola', JSON.stringify(place('#bola') ?? place('.bar-ngobrol')))
    } catch {}
  })
  addEventListener('pagereveal', ({ viewTransition }) => {
    unbridge()
    if (!viewTransition) return
    try {
      const before = sessionStorage.getItem('dari') ?? ''
      bridge(location.pathname, before, viewTransition)
      // Coming back, the scene stands as it was left, also before the engine has loaded.
      if (product(before)) page.remove('siaga', 'buka')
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
    if (!home(location.pathname) || location.hash || sessionStorage.getItem('buka')) return
    sessionStorage.setItem('buka', '1')
    page.add('buka')
  } catch {}
})()`
