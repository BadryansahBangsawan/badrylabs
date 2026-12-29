/**
 * Runs before the first paint: allows motion and sets the opening pose, once per visit. The classes
 * are described in `styles/app.css`. It is the one inline script of the site, so the content
 * security policy names its hash, see `server/security.ts`.
 */
export const beforePaint = `(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const page = document.documentElement.classList
  page.add('gerak', 'siaga')
  try {
    if (!/^\\/(en\\/?)?$/.test(location.pathname) || location.hash || sessionStorage.getItem('buka')) return
    sessionStorage.setItem('buka', '1')
    page.add('buka')
  } catch {}
})()`
