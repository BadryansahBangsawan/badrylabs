/** What the four scenes of the dive share. */
import { putar } from '../../bola/putar'
import type { Body, Hit, Ukuran } from '../../bola/scene'
import { pull, type Spring } from '../../bola/spring'

export const TENANG = matchMedia('(prefers-reduced-motion: reduce)').matches

export const bahasa = document.documentElement.lang === 'en' ? 'en' : 'id'
export const kata = (id: string, en: string) => (bahasa === 'en' ? en : id)

export const cari = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(`.halaman-awet ${selector}`) as T

export const batasi = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), high)

/** docs/motion.md: the spring of water. */
export const AIR: Spring = { stiffness: 60, damping: 9 }

export const getar = (lama = 10) => {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(lama)
}

/** Top of a section on the page. */
export const letak = (section: string) => cari(section).getBoundingClientRect().top + scrollY

/**
 * When the ball is at rest in a scene, as `pada`: it comes to its place at `turun` of the window,
 * goes along with the page, and dives on once the place is at 30%.
 */
export function selam(
  { istirahat: { y }, tinggi }: Ukuran,
  { turun = 0.76, terakhir = false } = {},
) {
  const tiba = (y - innerHeight * turun) / tinggi
  return {
    // The page ends before the last place is that high.
    tiba: terakhir ? Math.min(tiba, (tinggi - innerHeight - 8) / tinggi) : tiba,
    lepas: (y - innerHeight * 0.3) / tinggi,
  }
}

/** The hand is off and the ball swings under water, on its cord, until it hangs still. */
export function ayunan() {
  let time = 0
  return {
    mulai() {
      time = 0
    },
    get lama() {
      return time
    },
    langkah(ball: Body, { istirahat, lebar }: Ukuran, dt: number, top: number) {
      time += dt
      const x = { value: ball.x, speed: batasi(ball.vx, -2600, 2600) }
      const y = { value: ball.y, speed: batasi(ball.vy, -2600, 2600) }
      pull(x, istirahat.x, { stiffness: 34, damping: 3.4 }, dt)
      pull(y, istirahat.y, { stiffness: 62, damping: 6 }, dt)
      let benturan: Hit | undefined
      const wall = (
        at: typeof x,
        low: number,
        high: number,
        normal: (side: number) => Hit['normal'],
      ) => {
        const side = at.value < low ? 1 : at.value > high ? -1 : 0
        if (side === 0) return
        at.value = side > 0 ? low : high
        const speed = -at.speed * side
        if (speed <= 0) return
        at.speed = side * speed * 0.5
        benturan = { speed, normal: normal(side) }
      }
      // Its own place can be closer to the edge than the ball is wide.
      wall(x, ball.r, Math.max(lebar - ball.r, istirahat.x), (side) => ({ x: side, y: 0 }))
      wall(y, top + ball.r, Math.max(top + innerHeight - ball.r, istirahat.y), (side) => ({
        x: 0,
        y: side,
      }))
      Object.assign(ball, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
      const near = Math.hypot(ball.x - istirahat.x, ball.y - istirahat.y) < ball.r * 0.3
      const slow = Math.hypot(ball.vx, ball.vy) < ball.r * 3
      return { benturan, selesai: (near && slow) || time > 2.4 }
    },
  }
}

interface Butir {
  element: HTMLElement
  x: number
  y: number
  vx: number
  vy: number
  size: number
  age: number
  life: number
}

const MOST = 36

/**
 * Small bubbles that rise, or sand that settles again, on the stage `lantai`. They live for less
 * than a second and leave nothing behind.
 */
export function butiran(lantai: HTMLElement, warna: string, naik: number) {
  const all: Butir[] = []
  const run = putar((dt) => {
    for (let i = all.length - 1; i >= 0; i--) {
      const one = all[i] as Butir
      one.age += dt
      if (one.age > one.life) {
        one.element.remove()
        all.splice(i, 1)
        continue
      }
      const drag = Math.exp(-3.4 * dt)
      one.vx *= drag
      one.vy = one.vy * drag - naik * dt
      one.x += one.vx * dt
      one.y += one.vy * dt
      const t = one.age / one.life
      const size = one.size * Math.min(t * 8, 1, (1 - t) * 3)
      one.element.style.transform = `translate(${one.x.toFixed(1)}px,${one.y.toFixed(1)}px) scale(${size.toFixed(3)})`
    }
    return all.length > 0
  })
  return (
    at: { x: number; y: number; r: number },
    jumlah: number,
    laju: number,
    // Turns of a circle: everywhere, or a fan upwards.
    kipas: [number, number] = [0, 1],
  ) => {
    for (let i = 0; i < jumlah && all.length < MOST; i++) {
      const element = document.createElement('span')
      element.className = 'awet-buih'
      element.style.setProperty('--warna', warna)
      const [a, b] = kipas
      const angle = (a + ((b - a) * (i + Math.random())) / jumlah) * Math.PI * 2
      const speed = laju * (0.45 + Math.random() * 0.75)
      const half = lantai.offsetWidth < 700 ? 6 : 10
      all.push({
        element,
        x: at.x + Math.cos(angle) * at.r - half,
        y: at.y + Math.sin(angle) * at.r - half,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 0.35 + Math.random() * 0.95,
        age: 0,
        life: 0.5 + Math.random() * 0.45,
      })
      element.style.transform = 'scale(0)'
      lantai.appendChild(element)
    }
    run()
  }
}
