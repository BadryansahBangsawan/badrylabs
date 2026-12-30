/** Scene 2: the ball rolls down the check; when it lands, Yoga has clocked in. */
import gsap from 'gsap'
import type { Adegan, Ukuran } from '../bola/scene'

/** Both arms of the check stand at 45 degrees. */
const SLOPE = Math.SQRT1_2
/** The clock runs while the ball rolls and stops at 07:54. */
const MINUTES = 4

const find = <T extends HTMLElement>(selector: string) =>
  document.querySelector<T>(`.kerja ${selector}`) as T

/** Distance from the corner, along the long arm, where the ball comes down on it. */
function landing({ istirahat, lebar, tinggi }: Ukuran): number {
  const x = lebar * (lebar < tinggi ? 0.85 : 0.66)
  return Math.min((x - istirahat.x) / SLOPE, (istirahat.y * 0.94) / SLOPE)
}

const onArm = ({ istirahat: { x, y } }: Ukuran, distance: number) => ({
  x: x + distance * SLOPE,
  y: y - distance * SLOPE,
})

export function kerja(): Adegan {
  const english = document.documentElement.lang === 'en'
  const card = find('[data-kartu]')
  const check = find('[data-centang]')
  const long = find('[data-lengan="panjang"]')
  const short = find('[data-lengan="pendek"]')
  const phone = find('.hp')
  const clocks = [...document.querySelectorAll<HTMLElement>('.kerja [data-jam]')]
  const [done, waiting] = ['.kartu-hadir', '.kartu-belum'].map((face) => find(face)) as [
    HTMLElement,
    HTMLElement,
  ]
  // Nobody has clocked in until the ball has landed.
  gsap.set(card, { rotationX: 180 })
  let present = false
  let minute = -1

  function showMinute(value: number) {
    if (value === minute) return
    minute = value
    for (const clock of clocks) clock.textContent = `07:5${value}`
  }

  function turn(to: boolean, speed: number) {
    present = to
    done.setAttribute('aria-hidden', String(!to))
    waiting.setAttribute('aria-hidden', String(to))
    gsap.to(card, {
      rotationX: to ? 0 : 180,
      duration: speed > 0 ? 0.62 : 0,
      ease: 'back.out(1.7)',
      overwrite: true,
    })
  }

  return {
    id: 'kerja',
    cincin: '#ffffff',
    kendali: {
      peran: 'slider',
      nama: english
        ? 'Pull the ball up the check, let go to clock in'
        : 'Tarik bola ke atas centang, lepas untuk absen',
      titik: (value, ukuran) => onArm(ukuran, landing(ukuran) * value),
      arti: () =>
        present
          ? english
            ? 'Clocked in, 07:54'
            : 'Hadir, 07:54'
          : english
            ? 'Not clocked in'
            : 'Belum absen',
    },

    stasiun(ukuran) {
      const { istirahat, tahan } = ukuran
      const { r } = istirahat
      return [
        {
          ...onArm(ukuran, landing(ukuran)),
          r,
          pada: -0.5,
          lewat: 'jatuh',
          benturan: { x: -SLOPE, y: -SLOPE },
        },
        {
          ...istirahat,
          pada: 0.55,
          laju: (t) => 0.3 * t + 0.7 * t ** 2.2,
          benturan: { x: 0, y: -1 },
          dinding: true,
          istirahat: true,
        },
        { ...istirahat, pada: tahan },
      ]
    },

    rintangan(ukuran) {
      const { istirahat, lebar } = ukuran
      const box = ukuran.kotak(check)
      const corner = { x: box.x, y: box.y + box.h }
      // The gap between the middle of the arm and the ball that lies on it, less the ball itself.
      const thick = ((corner.y - istirahat.y) * SLOPE - istirahat.r) * 2
      const side = short.offsetWidth - thick
      return [
        {
          jenis: 'batang',
          a: corner,
          b: { x: corner.x + lebar * 2, y: corner.y - lebar * 2 },
          tebal: thick,
          padat: true,
        },
        {
          jenis: 'batang',
          a: corner,
          b: { x: corner.x - side * SLOPE, y: corner.y - side * SLOPE },
          tebal: thick,
          padat: true,
        },
      ]
    },

    // Up along the arm, so that it rolls back down.
    sentuh: ({ lebar }) => ({ vx: 420 + lebar * 0.25, vy: -1150 - lebar * 0.2 }),

    tiap({ x, y }, ukuran) {
      if (present) return
      const { istirahat } = ukuran
      const far = Math.hypot(x - istirahat.x, y - istirahat.y) / landing(ukuran)
      showMinute(Math.max(Math.floor(MINUTES - 0.01 - far * MINUTES), 0))
    },

    mendarat(speed) {
      showMinute(MINUTES)
      turn(true, speed)
      if (speed === 0) return
      const weight = Math.min(0.5 + speed / 1600, 1.6)
      const spring = { duration: 0.9, ease: 'elastic.out(1.1, 0.32)', overwrite: true }
      gsap.fromTo(long, { rotation: -45 + 0.9 * weight }, { rotation: -45, ...spring })
      gsap.fromTo(short, { rotation: -135 - 1.6 * weight }, { rotation: -135, ...spring })
      gsap.fromTo(check, { y: 7 * weight }, { y: 0, ...spring })
      gsap.fromTo(phone, { y: 5 * weight }, { y: 0, ...spring })
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(14)
    },

    pergi() {
      turn(false, 1)
    },
  }
}
