/** Height at which the bar looks down: the middle of its buttons. */
const LINE = 54

/** Dresses the bar for the scene under it and slides the marker to that product. */
export function followWorlds() {
  const bar = document.querySelector<HTMLElement>('.bar')
  const marker = bar?.querySelector<HTMLElement>('[data-penanda]')
  if (!bar || !marker) return

  // Without this script the bar scrolls away with the opening, whose colours it wears.
  bar.dataset.ikut = ''
  const links = [...bar.querySelectorAll<HTMLAnchorElement>('nav a')]

  function wear(scene: HTMLElement) {
    if (!bar || !marker) return
    bar.dataset.bar = scene.dataset.bar
    const index = links.findIndex((link) => link.hash === `#${scene.id}`)
    links.forEach((link, i) => {
      if (i === index) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
    })
    marker.style.opacity = index < 0 ? '0' : '1'
    if (index >= 0) marker.style.transform = `translateX(${index * 48}px)`
  }

  let watcher: IntersectionObserver | undefined
  function watch() {
    watcher?.disconnect()
    watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) wear(entry.target as HTMLElement)
      },
      { rootMargin: `-${LINE}px 0px -${Math.max(innerHeight - LINE - 1, 0)}px 0px` },
    )
    for (const scene of document.querySelectorAll('[data-bar][data-adegan]')) watcher.observe(scene)
  }

  watch()
  addEventListener('resize', watch, { passive: true })
}
