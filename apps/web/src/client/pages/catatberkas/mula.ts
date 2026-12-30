/**
 * Screen 1: the ball is the shutter. Pressed, it photographs the pile, and every paper snaps
 * straight. Thrown at the papers, it knocks them about, and takes the picture when it is home.
 */

import { putar } from '../../bola/putar'
import type { Adegan, Bola, Ukuran } from '../../bola/scene'
import { isStill, type Moving, pull, SETTLE, type Spring } from '../../bola/spring'
import { bunyi } from '../../bunyi'
import { bacaTumpukan, type Kertas, type Letak, tulisLetak } from './tumpukan'

/** Longer than a tap: the corners start to search. */
const HOLD = 220
/** Two pictures cannot follow each other faster, so the flash never flickers. */
const PAUSE = 450
/** A paper that straightens overshoots a little, one that is pushed slides. */
const SNAP: Spring = { stiffness: 260, damping: 21 }
const SLIDE: Spring = { stiffness: 90, damping: 15 }

const KEYS = ['x', 'y', 'putar', 'skala'] as const

interface Lembar extends Kertas {
  kini: Record<keyof Letak, Moving>
  tuju: Letak
  pegas: Spring
  bentuk: string
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)
const acak = (most: number) => (Math.random() * 2 - 1) * most

export function mula(): Adegan {
  const section = document.querySelector('.catatberkas-mula') as HTMLElement
  const find = <T extends Element>(selector: string) => section.querySelector<T>(selector) as T
  const tumpukan = find<HTMLElement>('[data-tumpukan]')
  const ring = find<HTMLButtonElement>('[data-rana]')
  const flash = find<HTMLElement>('[data-kilat]')
  const news = find<HTMLElement>('[data-kabar]')
  // The ball is the shutter now: the ring still takes a click, but it is no second control.
  ring.tabIndex = -1
  ring.setAttribute('aria-hidden', 'true')

  let sheets: Lembar[] = []
  /** Corner of the pile on the stage. */
  let corner = { x: 0, y: 0 }
  let straight = false
  /** The ball has pushed them since the last picture. */
  let pushed = false
  let taken = Number.NEGATIVE_INFINITY
  let near = true
  let played = false
  let waiting = 0
  let searching: Animation[] = []
  let timers: number[] = []

  function measure() {
    const before = sheets
    sheets = bacaTumpukan(tumpukan).map((paper, i) => {
      const was = before[i]
      // Asked again without a new size: a paper on its way goes on.
      if (was && was.w === paper.w && was.x === paper.x) return was
      const tuju = straight ? paper.rapi : paper.berantakan
      const still = (value: number): Moving => ({ value, speed: 0 })
      const { x, y, putar: turn, skala } = tuju
      const kini = { x: still(x), y: still(y), putar: still(turn), skala: still(skala) }
      return { ...paper, kini, tuju: { ...tuju }, pegas: SNAP, bentuk: '' }
    })
    for (const sheet of sheets) paint(sheet)
  }

  function paint(sheet: Lembar) {
    const { x, y, putar: turn, skala } = sheet.kini
    const bentuk = tulisLetak({ x: x.value, y: y.value, putar: turn.value, skala: skala.value })
    if (bentuk === sheet.bentuk) return
    sheet.bentuk = bentuk
    sheet.element.style.transform = bentuk
  }

  const run = putar((dt) => {
    let moving = false
    for (const sheet of sheets) {
      for (const key of KEYS) {
        const thing = sheet.kini[key]
        const goal = sheet.tuju[key]
        const close = key === 'skala' ? 0.0008 : 0.04
        if (thing.value === goal && thing.speed === 0) continue
        pull(thing, goal, sheet.pegas, dt)
        if (isStill(thing, goal, close)) Object.assign(thing, { value: goal, speed: 0 })
        else moving = true
      }
      paint(sheet)
    }
    return moving
  })

  function send(sheet: Lembar, tuju: Letak, pegas = SNAP) {
    sheet.tuju = { ...tuju }
    sheet.pegas = pegas
    run()
  }

  function stopSearch() {
    clearTimeout(waiting)
    for (const animation of searching) animation.cancel()
    searching = []
  }

  /** The corners look for the papers for as long as the shutter is held. */
  function search() {
    searching = sheets.map(({ bingkai }) => {
      const look = () =>
        `translate(${acak(9)}%, ${acak(7)}%) rotate(${acak(9)}deg) scale(${1 + acak(0.13)})`
      return bingkai.animate(
        { transform: [look(), look(), look(), look()], opacity: [1, 1, 1, 1] },
        {
          duration: 1100,
          iterations: Number.POSITIVE_INFINITY,
          direction: 'alternate',
          easing: 'ease-in-out',
        },
      )
    })
  }

  /** Behind the flash a straight pile falls apart again, never twice the same way. */
  function scatter() {
    straight = false
    for (const sheet of sheets) {
      const { berantakan, kini, w } = sheet
      const tuju = {
        x: acak(w * 0.05),
        y: acak(w * 0.05),
        putar: berantakan.putar + acak(5),
        skala: 1,
      }
      for (const key of KEYS) Object.assign(kini[key], { value: tuju[key], speed: 0 })
      send(sheet, tuju)
    }
  }

  /** Every picture comes through here. */
  function take() {
    if (performance.now() - taken < PAUSE) return
    taken = performance.now()
    stopSearch()
    for (const timer of timers) clearTimeout(timer)
    if (straight && !pushed) scatter()
    straight = true
    pushed = false
    news.textContent = ''
    bunyi('rana')
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12)
    flash.animate({ opacity: [1, 0] }, { duration: 110, easing: 'ease-in' })
    ring.animate(
      { scale: [0.93, 1.03, 0.99, 1] },
      { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    )

    // From the ID card up to F4, one after the other.
    const order = [...sheets].sort((a, b) => a.w * a.h - b.w * b.h)
    timers = order.map((sheet, i) => {
      sheet.bingkai.animate(
        {
          transform: [`rotate(${acak(7)}deg) scale(1.3)`, 'scale(0.97)', 'none', 'none'],
          opacity: [0, 1, 1, 0],
          offset: [0, 0.2, 0.28, 1],
        },
        { duration: 1150, delay: 30 + i * 45, easing: 'ease-out', fill: 'backwards' },
      )
      return window.setTimeout(
        () => {
          // Knocked away since: it stays where it was put.
          if (!pushed) send(sheet, sheet.rapi)
        },
        190 + i * 70,
      )
    })
    timers.push(
      window.setTimeout(() => {
        news.textContent = news.dataset.kata ?? ''
      }, 900),
    )
  }

  /** A ball in a hand or in the air pushes the papers it passes over. */
  function push({ x, y, vx, vy }: Bola) {
    const speed = Math.hypot(vx, vy)
    if (speed < 60) return
    const at = { x: x - corner.x, y: y - corner.y }
    // Only the paper on top is touched; the last one in the page lies highest.
    const sheet = sheets
      .filter(({ kini, w, h, x: px, y: py }) => {
        const angle = (-kini.putar.value * Math.PI) / 180
        const dx = at.x - px - kini.x.value
        const dy = at.y - py - kini.y.value
        const half = kini.skala.value / 2
        return (
          Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) < w * half &&
          Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) < h * half
        )
      })
      .at(-1)
    if (!sheet) return
    pushed = true
    const { kini, tuju, w, h } = sheet
    const share = 1 / 60
    const dx = at.x - sheet.x - kini.x.value
    const dy = at.y - sheet.y - kini.y.value
    const base = straight ? sheet.rapi : sheet.berantakan
    const most = tumpukan.offsetWidth * 0.2
    const force = Math.min(1600 / speed, 1) * 0.8 * share
    const turn = ((dx * vy - dy * vx) / (w * w + h * h)) * 300 * share * Math.min(1600 / speed, 1)
    send(
      sheet,
      {
        x: clamp(tuju.x + vx * force, base.x - most, base.x + most),
        y: clamp(tuju.y + vy * force, base.y - most, base.y + most),
        putar: clamp(tuju.putar + turn, base.putar - 24, base.putar + 24),
        skala: tuju.skala,
      },
      SLIDE,
    )
  }

  ring.addEventListener('click', take)

  function letGo() {
    stopSearch()
    played = true
    // Still over the ring: it snaps back into it, and the picture is taken.
    adegan.terbang = near ? home : undefined
    if (near) take()
  }

  const home: NonNullable<Adegan['terbang']> = (bola, dt, { istirahat }) => {
    const x = { value: bola.x, speed: bola.vx }
    const y = { value: bola.y, speed: bola.vy }
    pull(x, istirahat.x, SETTLE, dt)
    pull(y, istirahat.y, SETTLE, dt)
    Object.assign(bola, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
    return { selesai: Math.hypot(x.value - istirahat.x, y.value - istirahat.y) < 1 }
  }

  const adegan: Adegan = {
    id: 'catatberkas-mula',
    cincin: '#0a0a0b',
    jari: 'tahan',
    kendali: { peran: 'button', nama: ring.getAttribute('aria-label') ?? '' },
    stasiun(ukuran: Ukuran) {
      const { x, y } = ukuran.kotak(tumpukan)
      corner = { x, y }
      measure()
      return [{ ...ukuran.istirahat, pada: 0, istirahat: true }]
    },
    sentuh() {
      stopSearch()
      take()
      return undefined
    },
    pegang() {
      clearTimeout(waiting)
      waiting = window.setTimeout(search, HOLD)
    },
    lepas() {
      letGo()
      return false
    },
    batal: letGo,
    keluar: stopSearch,
    tiap(bola, { istirahat }) {
      const { x, y, r, bebas } = bola
      near = Math.hypot(x - istirahat.x, y - istirahat.y) < r * 0.8
      if (bebas && !near) push(bola)
    },
    mendarat(speed) {
      if (speed > 0 && performance.now() - taken > PAUSE) take()
      else if (played) take()
      played = false
    },
  }
  return adegan
}
