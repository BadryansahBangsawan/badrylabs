/** The floor: here the cord ends. The ball stirs up the sand; a tap pulls it back to the surface. */
import type { Buat } from '../../bola/pasang'
import type { Ukuran } from '../../bola/scene'
import { ayunan, batasi, butiran, cari, getar, kata, letak, selam } from './alat'
import { tali } from './tali'

export const dasar: Buat = (engine) => {
  const cord = tali()
  const swing = ayunan()
  const sand = butiran(cari('.awet-dasar > .lantai'), '#4b7d84', -520)
  let home = { x: 0, y: 0, r: 1 }
  let stage = 0

  return {
    id: 'awet-dasar',
    cincin: '#ffffff',
    kendali: {
      peran: 'button',
      nama: kata('Tarik bola ke permukaan', 'Pull the ball up to the surface'),
    },

    stasiun(ukuran: Ukuran) {
      const { istirahat } = ukuran
      home = istirahat
      stage = letak('.awet-dasar')
      const { tiba } = selam(ukuran, { terakhir: true })
      return [
        {
          ...istirahat,
          pada: tiba,
          istirahat: true,
          dinding: true,
          benturan: { x: 0, y: -1 },
        },
      ]
    },

    sentuh() {
      // The ball first goes back to its cord, then the page goes up with it.
      queueMicrotask(() => engine().pergiKe('layar-pertama'))
      cord.sentak(500)
      return undefined
    },
    lepas() {
      swing.mulai()
      return false
    },
    terbang(ball, dt, ukuran) {
      const floor = ukuran.istirahat.y
      const { selesai, benturan } = swing.langkah(ball, ukuran, dt, scrollY - stage)
      // It lies on the floor and does not go through it.
      if (ball.y > floor && ball.vy > 0) {
        const speed = ball.vy
        ball.y = floor
        ball.vy = speed > 90 ? -speed * 0.42 : 0
        if (speed > 160) {
          dust(ball, speed)
          return { selesai, benturan: { speed, normal: { x: 0, y: -1 } } }
        }
      }
      return { selesai, benturan }
    },
    batasi: (hand) => ({ x: hand.x, y: Math.min(hand.y, home.y) }),

    tiap({ x, y, r, vx, bebas }) {
      const top = stage - cord.halaman()
      cord.ikat({ x, y: y + top, r, vx }, home.x, bebas ? home.y - y : 0)
    },
    mendarat(speed) {
      if (speed < 60) return
      dust(home, speed)
      cord.sentak(-Math.min(speed, 900) * 0.5)
      getar(14)
    },
  }

  function dust({ x, y, r }: { x: number; y: number; r: number }, speed: number) {
    const force = batasi(speed / 1200, 0.25, 1)
    sand(
      { x, y: y + r * 0.72, r: r * 0.66 },
      Math.round(6 + force * 12),
      r * (2 + force * 4),
      [0.55, 0.95],
    )
  }
}
