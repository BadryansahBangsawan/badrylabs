import { Engine } from './engine'
import type { Adegan } from './scene'

/** Makes the behaviour of a scene; `engine()` answers once the ball has started. */
export type Buat = (engine: () => Engine) => Adegan

/** The ball of this page with the scenes that are on it: the owner can hide a product. */
export function pasangBola(adegan: Record<string, Buat>): Engine | undefined {
  const element = document.querySelector<HTMLElement>('#bola')
  if (!element) return undefined
  const here = Object.entries(adegan)
    .filter(([id]) => document.querySelector(`[data-adegan="${id}"]`))
    .map(([, make]) => make(() => engine))
  const engine: Engine = new Engine(element, here)
  return engine
}

/** Starts the ball on the page of a product. There is no opening: it lies where the page shows it. */
export function mulai(adegan: Record<string, Buat>) {
  const { classList } = document.documentElement
  const engine = pasangBola(adegan)
  classList.remove('siaga')
  if (!engine) return
  classList.add('hidup')
  engine.start()
  // The words can be taller once the fonts are there, and then the places below them move.
  if (document.fonts.status !== 'loaded') document.fonts.ready.then(engine.resize)
}
