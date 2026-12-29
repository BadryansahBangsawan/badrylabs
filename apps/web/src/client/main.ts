/**
 * The one script of the site, small on purpose: it works on markup the server sent and loads the
 * heavy parts after the first paint. Add a behaviour as a module of its own and start it here.
 */
import './errors'
import './clicks'
import './hari'
import './jam'
import './ngobrol'
import { followWorlds } from './top-bar'

followWorlds()

const root = document.documentElement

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
      const motion = await import('./motion')
      motion.start()
    } catch {
      // No motion code: the page stands as it does without script.
      root.classList.remove('buka', 'siaga')
    }
  })
}
