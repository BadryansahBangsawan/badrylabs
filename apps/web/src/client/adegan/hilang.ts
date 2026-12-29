/** The page that does not exist: the ball is the zero of 404, and the fours look after it. */
import gsap from 'gsap'
import type { Adegan } from '../bola/scene'

export function hilang(): Adegan {
  const english = document.documentElement.lang === 'en'
  const fours = [...document.querySelectorAll<HTMLElement>('.lost-digits > span')]
  gsap.set(fours, { transformOrigin: '50% 92%' })
  const lean = fours.map((four) => ({
    turn: gsap.quickTo(four, 'rotation', { duration: 0.4, ease: 'back.out(1.6)' }),
    middle: 0,
  }))
  let away = false

  return {
    id: 'hilang',
    cincin: '#f4f4f5',
    jari: 'tahan',
    kendali: {
      peran: 'button',
      nama: english ? 'Throw the zero away' : 'Lempar angka nolnya',
    },

    stasiun(ukuran) {
      fours.forEach((four, i) => {
        const box = ukuran.kotak(four)
        ;(lean[i] as (typeof lean)[number]).middle = box.x + box.w / 2
      })
      const { istirahat } = ukuran
      // The page has nothing to scroll to, but a path needs two ends.
      return [
        { ...istirahat, pada: 0, istirahat: true },
        { ...istirahat, pada: 1 },
      ]
    },

    sentuh: ({ lebar }) => ({ vx: lebar * 0.55, vy: -1700 }),

    tiap(ball, { istirahat, lebar }) {
      const far = Math.hypot(ball.x - istirahat.x, ball.y - istirahat.y)
      const looks = far > istirahat.r * 0.4
      if (!looks && !away) return
      away = looks
      // Each leans towards the ball, the more the further it went.
      const much = Math.min((far - istirahat.r * 0.4) / istirahat.r, 1)
      for (const { turn, middle } of lean) {
        const side = Math.max(Math.min((ball.x - middle) / (lebar * 0.3), 1), -1)
        turn(looks ? side * 15 * much : 0)
      }
    },

    // Back in its place it nudges both upright.
    mendarat(speed) {
      away = false
      for (const { turn } of lean) turn(0)
      if (speed === 0) return
      gsap.fromTo(
        fours,
        { y: Math.min(speed / 60, 14) },
        { y: 0, duration: 0.8, ease: 'elastic.out(1.1, 0.35)', overwrite: 'auto' },
      )
    },
  }
}
