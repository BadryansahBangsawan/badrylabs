/**
 * The one cord. It comes from above the window and ends in the ball, wherever that is. It trails
 * through the water behind a quick ball, and it hangs in a bow when the ball is lifted.
 */
import { putar } from '../../bola/putar'
import { isStill, type Moving, pull } from '../../bola/spring'
import { batasi, cari } from './alat'

const BOW = { stiffness: 95, damping: 8.5 }

function pasang() {
  const line = cari<SVGPathElement>('[data-tali-awet]')
  const bow: Moving = { value: 0, speed: 0 }
  let slack = 0
  let end = { x: 0, y: 0, r: 1 }
  let hook = 0
  let scroll = 0
  let drawn = ''

  function paint() {
    // Its hook is on the surface as long as that can be seen, and never far above the window.
    const from = Math.max(-scroll, -innerHeight * 0.3)
    const middle = (from + end.y) / 2
    const n = (value: number) => value.toFixed(1)
    const path = `M${n(hook)} ${n(from)}Q${n((hook + end.x) / 2 + bow.value * 2)} ${n(middle)} ${n(end.x)} ${n(end.y)}`
    if (path === drawn) return
    drawn = path
    line.setAttribute('d', path)
  }

  const run = putar((dt) => {
    pull(bow, slack, BOW, dt)
    const still = isStill(bow, slack, 0.3)
    if (still) Object.assign(bow, { value: slack, speed: 0 })
    paint()
    return !still
  })

  return {
    /** Read once a frame, before anything is written. */
    halaman() {
      scroll = window.scrollY
      return scroll
    },
    /**
     * The ball in the window, with its speed; `x` is where the cord hangs, `angkat` how much
     * shorter the way to the ball is than the cord.
     */
    ikat(ball: { x: number; y: number; r: number; vx: number }, x: number, angkat = 0) {
      hook = x
      end = ball
      const length = Math.max(ball.y + innerHeight * 0.3, 1)
      const most = ball.r * 1.3
      slack = angkat > 1 ? -Math.min(Math.sqrt(0.375 * length * angkat) * 0.5, most) : 0
      bow.speed -= batasi(ball.vx, -1500, 1500) * 0.03
      bow.value = batasi(bow.value, -most, most)
      paint()
      run()
    },
    /** Something shakes it. */
    sentak(speed: number) {
      bow.speed += speed
      run()
    },
  }
}

let one: ReturnType<typeof pasang> | undefined

export function tali() {
  one ??= pasang()
  return one
}
