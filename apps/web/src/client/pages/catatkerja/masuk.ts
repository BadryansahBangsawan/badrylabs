/** 07.54: the sun behind the foot of the first screen. Pushed up, it comes down on "Hadir". */
import { type Body, fly, type Hit } from '../../bola/physics'
import type { Adegan, Ukuran } from '../../bola/scene'
import { cari, getar, inggris, layar, lonjak, semua } from './alat'

/** Turns the card of the phone and says so. */
export function kartuAbsen() {
  const card = cari('masuk', '[data-kartu]')
  const [done, waiting] = [cari('masuk', '.kartu-hadir'), cari('masuk', '.kartu-belum')]
  const news = cari('masuk', '[data-kabar]')
  let present: boolean | undefined
  return {
    hadir: () => present === true,
    balik(to: boolean, motion = true) {
      if (to === present) return
      const first = present === undefined
      present = to
      done.setAttribute('aria-hidden', String(!to))
      waiting.setAttribute('aria-hidden', String(to))
      card.style.transition = motion && !first ? 'transform 620ms cubic-bezier(.3, 1.6, .5, 1)' : ''
      card.style.transform = to ? 'none' : 'rotateX(180deg)'
      if (!first) {
        news.textContent = to
          ? inggris
            ? 'Clocked in, 07.54'
            : 'Hadir, 07.54'
          : inggris
            ? 'Not clocked in'
            : 'Belum absen'
      }
    },
  }
}

export function masuk(): Adegan {
  const ball = document.querySelector('#bola') as HTMLElement
  const figures = semua('masuk', '.jam > [aria-hidden]')
  const phone = cari('masuk', '.hp')
  const stage = phone.closest('.lantai') as HTMLElement
  const card = kartuAbsen()
  card.balik(false)

  let boxes: { x: number; y: number; w: number; h: number }[] = []
  let base = 1
  let top = 0
  let time = 0
  let floors = 0
  let clipped = ''

  /** Pixels of the ball that are behind the foot of the section, in its own unscaled size. */
  function hide(pixels: number) {
    const value = pixels > 0.5 ? `inset(-20% -20% ${pixels.toFixed(1)}px)` : ''
    if (value === clipped) return
    clipped = value
    ball.style.clipPath = value
  }

  function launch() {
    top = -stage.getBoundingClientRect().top
    time = 0
    floors = 0
  }

  /** Flies between the edges of the window; its floor is the line the sun stands behind. */
  function move(ball: Body, dt: number, { lebar, istirahat }: Ukuran): Hit | undefined {
    const [last] = boxes.slice(-1)
    ball.y -= top
    const hit = fly(
      ball,
      {
        width: lebar,
        height: istirahat.y + ball.r - top,
        solids: boxes.map((box) => ({
          jenis: 'kotak',
          ...box,
          y: box.y - top,
          kena(speed) {
            if (box === last) card.balik(true)
            else {
              const figure = figures[boxes.indexOf(box)]
              if (figure && speed > 200) lonjak(figure, Math.min(speed / 40, 34))
            }
          },
        })),
      },
      dt,
    )
    ball.y += top
    return hit
  }

  return {
    id: 'masuk',
    cincin: '#ffffff',
    kendali: { peran: 'button', nama: inggris ? 'Clock in' : 'Absen masuk' },

    stasiun(ukuran) {
      const { istirahat, tinggi } = ukuran
      const { r } = istirahat
      base = ball.offsetWidth / 2
      boxes = [...figures, phone].map(ukuran.kotak)
      return [
        { ...istirahat, pada: 0, istirahat: true },
        // Up from behind the line before it leaves.
        { ...istirahat, y: tinggi - 1.04 * r, pada: layar(ukuran, 0.16) },
      ]
    },

    pegang() {
      card.balik(false)
      launch()
    },
    // High enough to knock on the figures, or on the card where that hangs lower.
    sentuh: ({ istirahat }) => {
      launch()
      return { vx: 0, vy: -1050 - istirahat.r * 2 }
    },
    lepas() {
      launch()
      return false
    },
    terbang(ball, dt, ukuran) {
      time += dt
      const benturan = move(ball, dt, ukuran)
      if (benturan?.normal.y === -1) {
        floors++
        card.balik(true)
      }
      return { benturan, selesai: floors > 1 || time > 2.4 }
    },

    tiap({ x, y, r, keadaan }, { istirahat, tinggi }) {
      const away = keadaan === 'mengikuti' && Math.abs(x - istirahat.x) > 1.5
      hide(keadaan === 'dipegang' || away ? 0 : ((y + r - tinggi) * base) / r)
    },
    keluar: () => hide(0),

    mendarat(speed) {
      if (speed === 0) return
      card.balik(true)
      getar()
    },
  }
}
