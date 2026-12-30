/** The first screen: the ball lies there as the way down, and the phone feels it. */
import gsap from 'gsap'
import type { Adegan, Point, Ukuran } from '../../bola/scene'
import { bunyi } from '../../bunyi'
import type { Mesin } from './alat'
import { adeganDi, cari, lang } from './isi'

export function mula(mesin: () => Mesin): Adegan {
  const section = adeganDi('mula')
  const phone = cari(section, '[data-ponsel]')
  const mascot = cari<SVGElement>(section, '[data-maskot]')
  const pupils = mascot.querySelectorAll<SVGElement>('[data-pupil]')
  let face = { x: 0, y: 0, r: 1 }

  /** The phone gives way to the hit, and the mascot in it throws up its arms. */
  function kena(speed: number, from?: Point) {
    const force = Math.min(speed / 1600, 1)
    if (from) {
      const side = Math.sign(face.x - from.x) || 1
      gsap
        .timeline({ defaults: { overwrite: true } })
        .to(phone, { x: side * 16 * force, rotation: side * 2.4 * force, duration: 0.09 })
        .to(phone, { x: 0, rotation: 0, duration: 0.9, ease: 'elastic.out(1, 0.35)' })
      bunyi('mendarat', speed)
    }
    for (const [side, svgOrigin, rotation] of [
      ['kiri', '40 74', 34],
      ['kanan', '120 74', -34],
    ] as const) {
      gsap
        .timeline({ defaults: { svgOrigin, overwrite: true } })
        .to(mascot.querySelector(`[data-lengan="${side}"]`), { rotation, duration: 0.13 })
        .to(
          mascot.querySelector(`[data-lengan="${side}"]`),
          { rotation: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)' },
          '+=0.25',
        )
    }
  }

  function tatap({ x, y }: Point) {
    const dx = x - face.x
    const dy = y - face.y
    const far = Math.hypot(dx, dy) || 1
    const reach = Math.min(far / face.r, 1)
    const move = `translate(${((dx / far) * 5 * reach).toFixed(1)}px,${((dy / far) * 5.4 * reach).toFixed(1)}px)`
    for (const pupil of pupils) if (pupil.style.transform !== move) pupil.style.transform = move
  }

  let ball: Point = { x: 0, y: 0 }
  const lebar = ({ lebar, tinggi }: Ukuran) => lebar >= 900 && lebar >= tinggi

  return {
    id: 'catatsaldo-mula',
    kendali: {
      peran: 'button',
      nama: lang === 'en' ? 'Down to the chat field' : 'Turun ke kolom chat',
    },
    stasiun(ukuran) {
      const box = ukuran.kotak(mascot)
      face = { x: box.x + box.w / 2, y: box.y + box.h * 0.45, r: box.w * 1.4 }
      return [{ ...ukuran.istirahat, pada: 0, istirahat: true }]
    },
    // On a phone the ball lies among the transactions in the jar, so there it is no obstacle.
    rintangan(ukuran) {
      if (!lebar(ukuran)) return []
      const { x, y, w, h } = ukuran.kotak(phone)
      return [{ jenis: 'kotak', x, y, w, h, kena: (speed) => speed > 200 && kena(speed, ball) }]
    },
    sentuh() {
      // Once the push is over: the page takes the ball along.
      setTimeout(() => mesin().pergiKe('ketik'))
      return undefined
    },
    tiap(bola) {
      ball = bola
      tatap(bola)
    },
    dekat: tatap,
    mendarat(speed) {
      if (speed > 200) kena(speed)
    },
  }
}
