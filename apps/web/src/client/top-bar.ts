/** Height at which the bar looks down: the middle of its buttons. */
const LINE = 54

/** Pixels between a title and the brand: gone at the first, whole from the second on. */
const NEAR = 5
const ROOM = 15
/** With motion the rows of a scene still move by themselves this long after the page, in ms. */
const AFTER = document.documentElement.classList.contains('gerak') ? 700 : 0

/**
 * The bar has no ground of its own, so the words of a scene that scrolls away pass right under the
 * brand. It makes room for them: gone before they touch, back when they have passed. While a scene
 * fills the window nothing passes and the brand stands.
 */
export function makeRoom() {
  const brand = document.querySelector<HTMLElement>('.bar-merek')
  const mark = brand?.querySelector('svg')
  if (!brand || !mark) return
  const scenes = [...document.querySelectorAll<HTMLElement>('[data-bar][data-adegan]')].map(
    (scene) => ({
      stage: scene.firstElementChild as HTMLElement,
      // The dark track of the switch too: the ink of the brand cannot be read on it. Anything else
      // a page wants to pass without the brand on it says `data-minggir`.
      words: scene.querySelectorAll(
        '.tombol, .alas, [data-minggir], .hitungan > span, :is(h1, h2, h3, p):not(.hanya-suara, .hitungan)',
      ),
    }),
  )
  let shown = 1

  function look() {
    if (!brand || !mark) return
    const { top, bottom } = mark.getBoundingClientRect()
    const { left, right } = brand.getBoundingClientRect()
    let gap = ROOM
    for (const { stage, words } of scenes) {
      const at = stage.getBoundingClientRect()
      if (at.top > bottom + ROOM || at.bottom < top - ROOM) continue
      const passes = at.top <= -1
      for (const word of words) {
        // A card at the very top of its stage is under the brand before the stage passes.
        if (!passes && !word.hasAttribute('data-minggir')) continue
        const box = word.getBoundingClientRect()
        if (box.width === 0 || box.left > right || box.right < left) continue
        gap = Math.min(gap, Math.max(box.top - bottom, top - box.bottom, 0))
      }
    }
    const now = Math.max(gap - NEAR, 0) / (ROOM - NEAR)
    if (now === shown) return
    shown = now
    brand.style.setProperty('--tampak', shown.toFixed(2))
    brand.style.pointerEvents = shown < 0.5 ? 'none' : ''
  }

  let frame = 0
  let until = 0
  const watch = () => {
    look()
    frame = performance.now() < until ? requestAnimationFrame(watch) : 0
  }
  const wake = () => {
    until = performance.now() + AFTER
    if (!frame) watch()
  }
  wake()
  addEventListener('scroll', wake, { passive: true })
  addEventListener('resize', wake, { passive: true })
  document.addEventListener('change', wake)
}

/** Dresses the bar for the scene under it and slides the marker to that product. */
export function followWorlds() {
  const bar = document.querySelector<HTMLElement>('.bar')
  const marker = bar?.querySelector<HTMLElement>('[data-penanda]')
  if (!bar || !marker) return

  // Without this script the bar scrolls away with the opening, whose colours it wears.
  bar.dataset.ikut = ''
  const links = [...bar.querySelectorAll<HTMLAnchorElement>('nav a')]
  // On the page of a product the marker stays on that product.
  const page = document.querySelector('[data-halaman]')

  function wear(scene: HTMLElement) {
    if (!bar || !marker) return
    bar.dataset.bar = scene.dataset.bar
    if (page) return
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
