/**
 * The one script of the site, small on purpose: it works on markup the server sent and loads the
 * heavy parts after the first paint. Add a behaviour as a module of its own and start it here.
 */
import './errors'
import './clicks'
import './hari'
import './jam'
import './ngobrol'
import './suara-sakelar'
import type { Buat } from './bola/pasang'
import { followWorlds, makeRoom } from './top-bar'

followWorlds()
makeRoom()

const root = document.documentElement

/**
 * The page of a product. Its folder in `client/pages/` is loaded on that page only: `gerak.ts`
 * exports `adegan`, what the ball does in each scene; `tenang.ts` exports `mulai`, the controls
 * without motion. A page without them gets the plain ball.
 */
const slug = document.querySelector<HTMLElement>('[data-halaman]')?.dataset.halaman
const gerak = import.meta.glob<{ adegan: Record<string, Buat> }>('./pages/*/gerak.ts')
const tenang = import.meta.glob<{ mulai: () => void }>('./pages/*/tenang.ts')

/**
 * While one page grows into the other, the ball that travels is the one the new page painted. The
 * engine starts when it has arrived, or that ball would be gone on the way.
 */
const arrived = () =>
  new Promise<void>((resolve) => {
    if (!root.classList.contains('jembatan')) return resolve()
    const watch = new MutationObserver(() => {
      if (root.classList.contains('jembatan')) return
      watch.disconnect()
      resolve()
    })
    watch.observe(root, { attributeFilter: ['class'] })
  })

async function startMotion() {
  if (!slug) {
    const { start } = await import('./motion')
    await arrived()
    return start()
  }
  const [{ mulai }, page] = await Promise.all([
    import('./bola/pasang'),
    gerak[`./pages/${slug}/gerak.ts`]?.(),
  ])
  await arrived()
  mulai(page?.adegan ?? {})
}

/** Runs once the page has been painted; a browser that does not tell gets two seconds. */
function afterFirstPaint(run: () => void) {
  let ran = false
  const once = () => {
    if (ran) return
    ran = true
    observer.disconnect()
    run()
  }
  const observer = new PerformanceObserver((list) => {
    if (list.getEntriesByName('first-contentful-paint').length > 0) once()
  })
  observer.observe({ type: 'paint', buffered: true })
  setTimeout(once, 2000)
}

if (root.classList.contains('gerak') && document.querySelector('#bola')) {
  afterFirstPaint(async () => {
    try {
      await startMotion()
    } catch {
      // No motion code: the page stands as it does without script.
      root.classList.remove('buka', 'siaga')
    }
  })
}

// Without motion the controls of the scenes still answer, each with its end state.
if (slug) {
  if (!root.classList.contains('gerak'))
    tenang[`./pages/${slug}/tenang.ts`]?.()
      .then((page) => page.mulai())
      .catch(() => {})
} else if (!root.classList.contains('gerak') && document.querySelector('#bola')) {
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return
      near.disconnect()
      import('./tenang').then(({ mulai }) => mulai()).catch(() => {})
    },
    { rootMargin: '50% 0px' },
  )
  for (const id of ['saldo', 'berkas', 'pairdraw', 'awet']) {
    const scene = document.querySelector(`[data-adegan="${id}"]`)
    if (scene) near.observe(scene)
  }
}
