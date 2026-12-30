/** 17.02: the sun goes over the sky and sets, and the bars of the people run with it. */
import { HARI, jamKe } from '../../../pages/catatkerja/hari'
import type { Adegan, Point, Ukuran } from '../../bola/scene'
import { bunyi } from '../../bunyi'
import { inggris, layar, semua } from './alat'

const PAGI = 360
const SORE = HARI[0]?.sampai ?? 1022

/** Sky from the line on the left to the resting place; it stands high in the middle of the day. */
function langit({ istirahat: { x, y, r }, lebar }: Ukuran, t: number): Point {
  const from = { x: lebar * 0.08, y: y + r * 0.4 }
  // Its edge comes near the top of the section at noon.
  const top = Math.min(r * 0.9, y - r * 0.4)
  const control = 2 * top - (from.y + y) / 2
  return {
    x: from.x + (x - from.x) * t,
    y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * control + t ** 2 * y,
  }
}

const saat = ({ x }: Point, { istirahat, lebar }: Ukuran) =>
  Math.min(Math.max((x - lebar * 0.08) / (istirahat.x - lebar * 0.08), 0), 1)

const menit = (t: number) => Math.round(PAGI + (SORE - PAGI) * t)

/** A tap takes the sun back to the morning, and the day runs once more. Seconds. */
const KEMBALI = 0.34
const JALAN = 1.15

export function pulang(): Adegan {
  const bars = semua('pulang', '[data-orang]').map((bar) => ({
    bar,
    dari: Number(bar.dataset.dari),
    // Dedi stays ten minutes longer than the page: his day is over when the sun is down.
    sampai: Math.min(Number(bar.dataset.sampai), SORE),
  }))
  const figures = semua('pulang', '.jam > [aria-hidden]')
  let now = -1
  let hour = -1
  let replay = 0

  function show(minute: number) {
    if (minute === now) return
    now = minute
    const time = jamKe(minute)
    figures.forEach((figure, i) => {
      if (figure.textContent !== time[i]) figure.textContent = time[i] ?? ''
    })
    for (const { bar, dari, sampai } of bars) {
      const part = Math.min(Math.max((minute - dari) / (sampai - dari), 0), 1)
      bar.style.clipPath =
        part === 1 ? '' : `inset(0 ${(100 - part * 100).toFixed(2)}% 0 0 round 99px)`
    }
  }
  show(PAGI)

  return {
    id: 'pulang',
    cincin: '#ffffff',
    jari: 'datar',
    kendali: {
      peran: 'slider',
      nama: inggris ? 'Pull the sun through the day' : 'Tarik matahari sepanjang hari',
      titik: (value, ukuran) => langit(ukuran, 1 - value),
      arti: (value) => jamKe(menit(1 - value)),
      langkah: 22,
      terbalik: true,
    },

    stasiun(ukuran) {
      const { istirahat } = ukuran
      const { r } = istirahat
      return [
        { ...langit(ukuran, 0), r, pada: layar(ukuran, -0.62), lewat: 'ikut' },
        {
          ...istirahat,
          pada: layar(ukuran, -0.08),
          lewat: (t) => langit(ukuran, t),
          istirahat: true,
        },
        { ...istirahat, pada: layar(ukuran, 0.02) },
      ]
    },

    rel: (point, ukuran) => langit(ukuran, saat(point, ukuran)),
    batasi: (hand, ukuran) => langit(ukuran, saat(hand, ukuran)),
    lepas: () => true,
    sentuh() {
      replay = 0
      return { vx: 0, vy: 0 }
    },
    terbang(ball, dt, ukuran) {
      replay += dt
      const back = Math.min(replay / KEMBALI, 1)
      const on = Math.min(Math.max((replay - KEMBALI) / JALAN, 0), 1)
      const t = back < 1 ? 1 - back * back * (3 - 2 * back) : on * on * (3 - 2 * on)
      const at = langit(ukuran, t)
      ball.vx = (at.x - ball.x) / dt
      ball.vy = (at.y - ball.y) / dt
      ball.x = at.x
      ball.y = at.y
      if (on < 1) return { selesai: false }
      ball.vx = 0
      ball.vy = 0
      return { selesai: true }
    },

    tiap(ball, ukuran) {
      show(menit(saat(ball, ukuran)))
      const full = Math.floor(now / 60)
      if (ball.keadaan === 'dipegang' && hour >= 0 && full !== hour) bunyi('takik')
      hour = full
    },
    mendarat: () => show(SORE),
  }
}
