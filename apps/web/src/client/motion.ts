/** Everything that moves. Loaded after the first paint, only where motion is welcome. */
import { awet } from './adegan/awet'
import { beranda, buka } from './adegan/beranda'
import { berkas } from './adegan/berkas'
import { garis } from './adegan/garis'
import { hilang } from './adegan/hilang'
import { kerja } from './adegan/kerja'
import { lain } from './adegan/lain'
import { pairdraw } from './adegan/pairdraw'
import { sakelar } from './adegan/sakelar'
import { saldo } from './adegan/saldo'
import { tutup } from './adegan/tutup'
import { Engine } from './bola/engine'

/** Time the finished B stands still before the ball gets restless. */
const CALM = 500

export function start() {
  const root = document.documentElement
  const element = document.querySelector<HTMLElement>('#bola')
  if (!element) return

  const scenes = {
    beranda: () => beranda(() => engine.hemat),
    kerja,
    saldo: () => saldo(() => engine),
    berkas,
    pairdraw,
    awet,
    lain: () => lain(() => engine.pindah()),
    garis: () => garis((nilai) => engine.pasang(nilai)),
    sakelar,
    tutup,
    hilang,
  }
  // The owner can hide a product, and then its scene is not on the page.
  const here = Object.entries(scenes)
    .filter(([id]) => document.querySelector(`[data-adegan="${id}"]`))
    .map(([, make]) => make())
  const engine: Engine = new Engine(element, here)
  const run = () => {
    const script = root.classList.contains('buka') && window.scrollY < 4 ? buka() : undefined
    root.classList.remove('buka', 'siaga')
    root.classList.add('hidup')
    engine.start(script)
  }

  const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
  const wait = root.classList.contains('buka') ? painted + CALM - performance.now() : 0
  setTimeout(run, Math.max(wait, 0))

  // A chosen row or step takes the resting place of the ball with it.
  document.addEventListener('change', engine.pindah)

  for (const link of document.querySelectorAll<HTMLAnchorElement>('.bar nav a')) {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
      if (!engine.pergiKe(link.hash.slice(1))) return
      event.preventDefault()
      history.pushState(null, '', link.hash)
    })
  }
}
