/** Everything that moves. Loaded after the first paint, only where motion is welcome. */
import { beranda, buka } from './adegan/beranda'
import { kerja } from './adegan/kerja'
import { Engine } from './bola/engine'

/** Time the finished B stands still before the ball gets restless. */
const CALM = 500

export function start() {
  const root = document.documentElement
  const element = document.querySelector<HTMLElement>('#bola')
  if (!element) return

  const engine: Engine = new Engine(element, [beranda(() => engine.hemat), kerja()])
  const run = () => {
    const script = root.classList.contains('buka') && window.scrollY < 4 ? buka() : undefined
    root.classList.remove('buka', 'siaga')
    root.classList.add('hidup')
    engine.start(script)
  }

  const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
  const wait = root.classList.contains('buka') ? painted + CALM - performance.now() : 0
  setTimeout(run, Math.max(wait, 0))

  for (const link of document.querySelectorAll<HTMLAnchorElement>('.bar nav a')) {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
      if (!engine.pergiKe(link.hash.slice(1))) return
      event.preventDefault()
      history.pushState(null, '', link.hash)
    })
  }
}
