/**
 * Screen 2: the ball is the handle of the divider. Left of it lies the photo with the shadow of a
 * hand, right of it the clean page. The line bends like a string when it is pulled fast.
 */
import { putar } from '../../bola/putar'
import type { Adegan, Ukuran } from '../../bola/scene'
import { isStill, type Moving, pull, SETTLE, type Spring } from '../../bola/spring'
import { bunyi } from '../../bunyi'
import { saat } from './saat'

/** The ends of the line follow the ball like cloth. */
const CLOTH: Spring = { stiffness: 230, damping: 13 }
const STEP = 5

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

export function bayangan(): Adegan {
  const section = document.querySelector('.catatberkas-bayangan') as HTMLElement
  const find = <T extends Element>(selector: string) => section.querySelector<T>(selector) as T
  const paper = find<HTMLElement>('[data-surat]')
  const dirty = find<HTMLElement>('[data-sebelum]')
  const line = find<SVGPathElement>('[data-lengkung]')
  const edge = find<HTMLElement>('[data-batas]')
  const range = find<HTMLInputElement>('[data-geser]')

  let share = Number(getComputedStyle(section).getPropertyValue('--bagian'))
  /** The part of the page in the window, the line and the room of the ball, in pixels. */
  let left = 0
  let right = 1
  let top = 0
  let foot = 1
  let sheet = { y: 0, h: 1 }
  let low = 0
  let high = 1
  let zone = 1
  let home = { x: 0, y: 0, r: 1 }

  const middle: Moving = { value: 0, speed: 0 }
  const end: Moving = { value: 0, speed: 0 }
  let at = 0
  let following = false
  let landed = false
  let drawn = ''

  const lineOf = (part: number) => left + part * (right - left)
  /**
   * The ball stays in the window, but the line reaches the edge of the page: over the last bit the
   * line runs ahead of the ball.
   */
  function lineAt(ball: number): number {
    if (ball < low + zone && left < low)
      return left + clamp((ball - low) / zone, 0, 1) * (low + zone - left)
    if (ball > high - zone && right > high)
      return right - clamp((high - ball) / zone, 0, 1) * (right - high + zone)
    return clamp(ball, left, right)
  }
  function ballAt(x: number): number {
    if (x < low + zone && left < low) return low + ((x - left) / (low + zone - left)) * zone
    if (x > high - zone && right > high) return high - ((right - x) / (right - high + zone)) * zone
    return x
  }

  function paint() {
    const x = middle.value
    const e = clamp(end.value, left - (right - left) * 0.05, right)
    const up = Math.max(at, top + 20)
    const a = (top + up) / 2
    const b = (up + foot) / 2
    const f = (value: number) => value.toFixed(1)
    const bend = (dx: number, dy: number) => {
      const [ex, mx, y0, ya, y1, yb, y2] = [
        e - dx,
        x - dx,
        top - dy,
        a - dy,
        up - dy,
        b - dy,
        foot - dy,
      ].map(f)
      return `${ex} ${y0}C${ex} ${ya} ${mx} ${ya} ${mx} ${y1}C${mx} ${yb} ${ex} ${yb} ${ex} ${y2}`
    }
    const now = bend(0, 0)
    if (now === drawn) return
    drawn = now
    line.setAttribute('d', `M${now}`)
    const on = bend(left, sheet.y)
    const far = -(right - left)
    dirty.style.clipPath = `path("M${far} ${f(top - sheet.y)}L${on}L${far} ${f(foot - sheet.y)}Z")`
  }

  const run = putar((dt) => {
    let moving = false
    const goal = lineOf(share)
    if (!following) {
      pull(middle, goal, SETTLE, dt)
      if (isStill(middle, goal, 0.2)) Object.assign(middle, { value: goal, speed: 0 })
      else moving = true
    }
    pull(end, middle.value, CLOTH, dt)
    if (isStill(end, middle.value, 0.2)) Object.assign(end, { value: middle.value, speed: 0 })
    else moving = true
    paint()
    return moving
  })

  /** Keeps the place of the line; the resting place of the ball goes with it. */
  function choose(part: number) {
    share = clamp(part, 0, 1)
    section.style.setProperty('--bagian', share.toFixed(4))
  }

  const percent = () => Math.round(share * 100)
  const adegan: Adegan = {
    id: 'catatberkas-bayangan',
    cincin: '#0a0a0b',
    jari: 'datar',
    kendali: {
      peran: 'slider',
      nama: range.getAttribute('aria-label') ?? '',
      titik: () => home,
      arti: () => `${100 - percent()}% ${range.dataset.kata}`,
      tetap: {
        dari: 0,
        sampai: 100,
        langkah: STEP,
        nilai: percent,
        pilih(value) {
          if (value !== percent()) bunyi('takik', 500)
          choose(value / 100)
        },
      },
    },

    stasiun(ukuran: Ukuran) {
      const { kotak, istirahat, lebar } = ukuran
      const { r } = istirahat
      const page = kotak(paper)
      const span = kotak(edge)
      left = page.x
      right = Math.min(page.x + page.w, lebar)
      sheet = { y: page.y, h: page.h }
      top = span.y
      foot = span.y + span.h
      low = Math.max(left, r + 2)
      high = Math.min(right, lebar - r - 2)
      zone = Math.min(r, (high - low) / 4)
      home = { x: ballAt(lineOf(share)), y: istirahat.y, r }
      section.style.setProperty('--titik', `${home.x.toFixed(1)}px`)
      if (!following) {
        at = home.y
        // Measured again without a change, for example after a resize: no movement.
        if (!drawn) for (const thing of [middle, end]) thing.value = lineOf(share)
      }
      run()
      return [{ ...home, pada: saat(ukuran, 0.88), sendiri: true, istirahat: true }]
    },

    batasi(hand) {
      const far = home.r * 1.6
      return { x: clamp(hand.x, low, high), y: clamp(hand.y, home.y - far, home.y + far) }
    },
    lepas() {
      choose((middle.value - left) / (right - left))
      return false
    },
    batal() {
      choose((middle.value - left) / (right - left))
    },
    /** One tap wipes the whole page; the next one puts the line back in the middle. */
    sentuh() {
      choose(share > 0.02 ? 0 : 0.5)
      return undefined
    },
    terbang(bola, dt) {
      bola.vx *= Math.exp(-1.7 * dt)
      bola.x += bola.vx * dt
      const y = { value: bola.y, speed: bola.vy }
      pull(y, home.y, SETTLE, dt)
      Object.assign(bola, { y: y.value, vy: y.speed })
      let benturan: { speed: number; normal: { x: number; y: number } } | undefined
      if (bola.x < low || bola.x > high) {
        benturan = { speed: Math.abs(bola.vx), normal: { x: bola.x < low ? 1 : -1, y: 0 } }
        bola.x = clamp(bola.x, low, high)
        bola.vx *= -0.55
      }
      const selesai = Math.abs(bola.vx) < 30 && isStill(y, home.y, 1)
      if (selesai) choose((lineAt(bola.x) - left) / (right - left))
      return { benturan, selesai, menetap: selesai }
    },

    tiap({ x, y, keadaan }) {
      const was = following
      following =
        keadaan === 'dipegang' ||
        keadaan === 'dilempar' ||
        keadaan === 'pulang' ||
        keadaan === 'terpasang'
      if (following) {
        const next = lineAt(x)
        if (!was || next !== middle.value || y !== at) {
          middle.value = next
          middle.speed = 0
          at = clamp(y, top + 20, foot - 20)
          run()
        }
      } else if (was) run()
    },
    keluar() {
      following = false
      at = home.y
      run()
    },
    mendarat(speed) {
      // The line trembles from the blow.
      if (speed > 0 && !landed) end.speed += Math.min(speed, 1400) * 0.7
      landed = true
      run()
    },
    pergi() {
      landed = false
    },
  }
  return adegan
}
