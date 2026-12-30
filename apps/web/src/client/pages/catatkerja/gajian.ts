/** Payday: the ball lands on the payslip as its check, and the slip adds up. */
import { rupiah, SLIP } from '../../../pages/catatkerja/hari'
import type { Adegan } from '../../bola/scene'
import { cari, getar, gulirAngka, inggris, layar, lonjak, semua } from './alat'

export function gajian(): Adegan {
  const section = cari('gajian', '.lantai').parentElement as HTMLElement
  const slip = cari('gajian', '[data-slip]')
  const net = cari('gajian', '[data-bersih]')
  const rows = semua('gajian', '[data-baris]')
  const roll = gulirAngka(net, rupiah)
  let timers: ReturnType<typeof setTimeout>[] = []

  /** Row by row, each with what it does to the sum. */
  function addUp() {
    let sum = 0
    SLIP.forEach((amount, i) => {
      const from = sum
      sum += amount
      const to = sum
      timers.push(
        setTimeout(() => {
          roll(from, to, 260)
          const row = rows[i]
          if (row) lonjak(row, 8)
        }, i * 280),
      )
    })
  }

  return {
    id: 'gajian',
    cincin: '#ffffff',
    kendali: { peran: 'button', nama: inggris ? 'Stamp the payslip' : 'Cap slip gajinya' },

    stasiun(ukuran) {
      const { istirahat } = ukuran
      // It waits behind the line of the third scene and comes down once its place is in the window.
      const seen = (istirahat.y + istirahat.r * 0.4 - innerHeight) / ukuran.tinggi
      return [
        {
          ...istirahat,
          pada: Math.max(seen, layar(ukuran, -0.55)),
          lewat: 'lompat',
          sendiri: true,
          istirahat: true,
        },
      ]
    },

    mendarat(speed) {
      section.dataset.cap = ''
      if (speed === 0) return
      getar()
      const weight = Math.min(0.4 + speed / 1800, 1.4)
      slip.animate(
        {
          transform: [
            'none',
            `translateY(${9 * weight}px) rotate(${0.7 * weight}deg)`,
            `translateY(${-3 * weight}px) rotate(${-0.25 * weight}deg)`,
            'none',
          ],
        },
        { duration: 520, easing: 'ease-out' },
      )
      for (const timer of timers) clearTimeout(timer)
      timers = []
      addUp()
    },
    pergi() {
      delete section.dataset.cap
    },
  }
}
