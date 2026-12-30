/** Kasbon: the ball knocks the advances off the balance, the oldest first. */
import { KASBON, rupiah } from '../../../pages/catatkerja/hari'
import { fly } from '../../bola/physics'
import type { Adegan, Ukuran } from '../../bola/scene'
import { bunyi } from '../../bunyi'
import { cari, getar, gulirAngka, inggris, layar, semua, TENANG } from './alat'

/** The three pieces and the balance: `ambil` takes the next one, `penuh` puts all back. */
export function tiket() {
  const pieces = semua('kasbon', '[data-potongan]').reverse()
  const balance = cari('kasbon', '[data-sisa]')
  const news = cari('kasbon', '[data-kabar]')
  const roll = gulirAngka(balance, rupiah)
  const flights: (Animation | undefined)[] = []
  let gone = 0
  const left = (n: number) => (pieces.length - n) * KASBON.jumlah

  function say() {
    const rest = rupiah(left(gone))
    if (gone === pieces.length) news.textContent = inggris ? 'Paid off' : 'Lunas'
    else news.textContent = inggris ? `${rest} left` : `Sisa kasbon ${rest}`
  }

  return {
    get berikut() {
      return pieces[gone]
    },
    /** The next piece hangs by its corner. */
    sobek() {
      const next = pieces[gone]
      if (!next || next.classList.contains('sobek')) return
      const from = getComputedStyle(next).transform
      next.classList.add('sobek')
      if (TENANG) return
      next.animate(
        {
          transform: [from === 'none' ? 'translate(0, 0)' : from, getComputedStyle(next).transform],
        },
        { duration: 420, easing: 'cubic-bezier(.3, 1.9, .5, 1)' },
      )
    },
    ambil(arah = 1) {
      const piece = pieces[gone]
      if (!piece) return
      const { transform } = getComputedStyle(piece)
      const start = transform === 'none' ? 'matrix(1, 0, 0, 1, 0, 0)' : transform
      flights[gone] = piece.animate(
        {
          transform: [
            start,
            `translate(${arah * 60}px, ${innerHeight * 0.18}px) ${start} rotate(${arah * 16}deg)`,
            `translate(${arah * 150}px, ${innerHeight * 1.1}px) ${start} rotate(${arah * 62}deg)`,
          ],
          offset: [0, 0.4, 1],
          easing: ['cubic-bezier(.3, 0, .8, .7)', 'linear'],
        },
        { duration: TENANG ? 0 : 640, fill: 'forwards' },
      )
      piece.setAttribute('aria-hidden', 'true')
      roll(left(gone), left(gone + 1), 520)
      gone++
      say()
    },
    penuh() {
      gone = 0
      pieces.forEach((piece, i) => {
        flights[i]?.cancel()
        piece.classList.remove('sobek')
        piece.removeAttribute('aria-hidden')
        if (TENANG) return
        piece.animate(
          { transform: [`translateY(${innerHeight * 0.7}px) rotate(12deg)`, 'none'] },
          {
            duration: 520,
            delay: (pieces.length - 1 - i) * 70,
            easing: 'cubic-bezier(.2, 1.25, .4, 1)',
            fill: 'backwards',
          },
        )
      })
      roll(0, left(0), 620)
      say()
    },
  }
}

/** Seconds from the ball to the piece it is aimed at. */
const AIM = 0.36
const GRAVITY = 3000

export function kasbon(): Adegan {
  const ticket = tiket()
  const stage = cari('kasbon', '.lantai')
  let target: { x: number; y: number; w: number; h: number } | undefined
  let top = 0
  let time = 0
  let struck = 0

  function aim(ukuran: Ukuran) {
    top = -stage.getBoundingClientRect().top
    time = 0
    struck = 0
    target = ticket.berikut && ukuran.kotak(ticket.berikut)
  }
  let measured: Ukuran | undefined

  return {
    id: 'kasbon',
    cincin: '#0b1f5c',
    kendali: {
      peran: 'button',
      nama: inggris ? 'Knock an advance off the balance' : 'Potong satu kasbon',
    },

    stasiun(ukuran) {
      measured = ukuran
      const { istirahat } = ukuran
      return [
        {
          ...istirahat,
          pada: layar(ukuran, -0.4),
          lewat: 'ikut',
          benturan: { x: 0, y: -1 },
          istirahat: true,
        },
        { ...istirahat, pada: layar(ukuran, 0.04) },
      ]
    },

    sentuh(ukuran) {
      if (!ticket.berikut) {
        ticket.penuh()
        setTimeout(ticket.sobek, 760)
        aim(ukuran)
        return { vx: 0, vy: -700 }
      }
      aim(ukuran)
      if (!target) return undefined
      const { x, y } = ukuran.istirahat
      const dx = target.x + target.w * 0.55 - x
      const dy = target.y + target.h * 0.2 - y
      return { vx: dx / AIM, vy: dy / AIM - (GRAVITY * AIM) / 2 }
    },
    lepas() {
      if (measured) aim(measured)
      return false
    },

    terbang(ball, dt, { lebar }) {
      time += dt
      ball.y -= top
      let benturan = fly(ball, { width: lebar, height: innerHeight, solids: [] }, dt)
      ball.y += top
      if (target && !struck) {
        const { x, y, w, h } = target
        const nx = ball.x - Math.min(Math.max(ball.x, x), x + w)
        const ny = ball.y - Math.min(Math.max(ball.y, y), y + h)
        if (Math.hypot(nx, ny) < ball.r * 0.8) {
          const speed = Math.hypot(ball.vx, ball.vy)
          struck = time
          ticket.ambil(ball.vx < -200 ? -1 : 1)
          setTimeout(ticket.sobek, 420)
          bunyi('koin', speed)
          getar()
          ball.vx *= -0.25
          ball.vy = -Math.min(Math.abs(ball.vy) * 0.55, 900)
          benturan = { speed, normal: { x: 0, y: -1 } }
        }
      }
      return { benturan, selesai: (struck > 0 && time - struck > 0.24) || time > 1.8 }
    },

    mendarat() {
      if (ticket.berikut) ticket.sobek()
    },
  }
}
