/** Deep water: the ball is an eye on the notch. Where it is, the panel comes out and fills. */
import { putar } from '../../bola/putar'
import type { Adegan, Bola, Ukuran } from '../../bola/scene'
import { isStill, type Moving, pull } from '../../bola/spring'
import { bunyi } from '../../bunyi'
import { AIR, ayunan, batasi, getar, kata, letak, selam } from './alat'
import { pulau } from './pulau'
import { tali } from './tali'

const KELUAR = { stiffness: 210, damping: 17 }

export function dalam(): Adegan {
  const cord = tali()
  const panel = pulau()
  const swing = ayunan()
  let home = { x: 0, y: 0, r: 1 }
  let stage = 0
  let goal = 0
  const open: Moving = { value: 0, speed: 0 }
  const levels: Moving[] = Array.from({ length: 5 }, () => ({ value: 0, speed: 0 }))
  const slosh: Moving = { value: 0, speed: 0 }
  panel.buka(0)
  panel.isi([0, 0, 0, 0, 0], 0)

  const run = putar((dt) => {
    pull(open, goal, KELUAR, dt)
    let moving = !isStill(open, goal, 0.002)
    if (!moving) Object.assign(open, { value: goal, speed: 0 })
    levels.forEach((level, i) => {
      // One after the other, once there is room for them.
      const full = batasi((open.value - 0.45 - i * 0.07) * 4, 0, 1)
      pull(level, full, AIR, dt)
      if (isStill(level, full, 0.002)) Object.assign(level, { value: full, speed: 0 })
      else moving = true
    })
    pull(slosh, 0, { stiffness: 70, damping: 5 }, dt)
    if (isStill(slosh, 0, 0.2)) Object.assign(slosh, { value: 0, speed: 0 })
    else moving = true
    panel.buka(open.value)
    panel.isi(
      levels.map(({ value }) => value),
      slosh.value,
    )
    return moving
  })

  /** One law for the scroll, the hand and a throw: the further the ball is away, the less is out. */
  function watch({ x, y, r, vx, vy, bebas }: Bola) {
    const away =
      y > home.y ? Math.abs(x - home.x) * 0.5 : Math.hypot((x - home.x) * 0.5, y - home.y)
    // On its way down it is quick: the panel comes to meet it.
    const far = bebas ? r * 2.4 : r * 5.5
    const now = 1 - batasi((away - r * 0.15) / far, 0, 1)
    if (now > 0.5 && goal <= 0.5) bunyi('sakelar', 700)
    goal = now
    slosh.speed += batasi(vx + vy * 0.3, -1400, 1400) * 0.05
    panel.kabari(now > 0.5)
    run()
  }

  return {
    id: 'awet-dalam',
    cincin: '#ffffff',
    bunyi: 'takik',
    kendali: {
      peran: 'button',
      nama: kata('Lirik panel di notch', 'Peek at the panel in the notch'),
    },

    stasiun(ukuran: Ukuran) {
      const { istirahat } = ukuran
      home = istirahat
      stage = letak('.awet-dalam')
      panel.ukur()
      const { tiba, lepas } = selam(ukuran, { turun: 0.86 })
      return [
        { ...istirahat, pada: tiba, istirahat: true, benturan: { x: 0, y: -1 } },
        { ...istirahat, pada: lepas },
      ]
    },

    sentuh() {
      swing.mulai()
      // Up far enough that the panel goes in, and out again when it comes back.
      return { vx: 0, vy: -home.r * 34 }
    },
    lepas() {
      swing.mulai()
      return false
    },
    terbang(ball, dt, ukuran) {
      return swing.langkah(ball, ukuran, dt, scrollY - stage)
    },

    dekat(bola) {
      watch(bola)
    },
    tiap(bola) {
      const top = stage - cord.halaman()
      const { x, y, r, vx, bebas } = bola
      watch(bola)
      cord.ikat({ x, y: y + top, r, vx }, home.x, bebas ? home.y - y : 0)
    },
    mendarat(speed) {
      goal = 1
      if (speed === 0) {
        Object.assign(open, { value: 1, speed: 0 })
        for (const level of levels) Object.assign(level, { value: 1, speed: 0 })
      } else getar()
      run()
    },
  }
}
