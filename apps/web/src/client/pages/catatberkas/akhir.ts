/**
 * Screen 4: the ball lies on the folder beside the face of the logo. The eyes never let go of it;
 * hit by it, the face blinks and ducks.
 */
import type { Adegan, Bola, Point, Solid, Ukuran } from '../../bola/scene'
import { saat } from './saat'

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)

export function akhir(): Adegan {
  const section = document.querySelector('.catatberkas-akhir') as HTMLElement
  const find = <T extends Element>(selector: string) => section.querySelector<T>(selector) as T
  const face = find<HTMLElement>('[data-muka]')
  const eyes = [...section.querySelectorAll<HTMLElement>('[data-mata]')]
  const place = find<HTMLElement>('[data-stasiun]')
  const news = find<HTMLElement>('[data-kabar]')
  const folders = [...section.querySelectorAll<SVGPathElement>('[data-map]')]

  let spots: Point[] = []
  let solids: Solid[] = []
  let far = 1
  let reach = 1
  let looked = ''
  let last = 0

  /** The upper edge of the folder in pieces, from the curve of the drawing itself. */
  function edge(ukuran: Ukuran): Solid[] {
    const path = folders.find((one) => one.getClientRects().length > 0)
    const svg = path?.ownerSVGElement
    if (!path || !svg) return []
    const box = ukuran.kotak(svg)
    const u = box.w / svg.viewBox.baseVal.width
    const points: Point[] = []
    const long = path.getTotalLength()
    // Along the top only: the path turns down at its far right end.
    for (let i = 0; i <= 160; i++) {
      const { x, y } = path.getPointAtLength((long * i) / 160)
      const before = points.at(-1)
      if (before && x * u + box.x <= before.x) break
      points.push({ x: x * u + box.x, y: y * u + box.y })
    }
    // Thick, so that a fast ball cannot pass through it.
    const tebal = box.w * 0.05
    return points.slice(1).map((b, i) => {
      const a = points[i] as Point
      const down = tebal / 2
      return {
        jenis: 'batang',
        a: { x: a.x, y: a.y + down },
        b: { x: b.x, y: b.y + down },
        tebal,
        padat: true,
      }
    })
  }

  function hit(speed: number) {
    const now = performance.now()
    if (speed < 120 || now - last < 260) return
    last = now
    const deep = clamp(speed / 1800, 0.25, 1) * 11
    face.animate(
      { transform: ['none', `translateY(${deep}%) scaleY(0.96)`, 'translateY(-3%)', 'none'] },
      { duration: 520, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    )
    blink()
    news.textContent = ''
    requestAnimationFrame(() => {
      news.textContent = news.dataset.kata ?? ''
    })
  }

  function blink() {
    for (const eye of eyes)
      eye.animate({ scale: ['1 1', '1 0.08', '1 0.08', '1 1'] }, { duration: 230 })
  }

  function look({ x, y, bebas }: Bola) {
    const moves = eyes.map((_, i) => {
      const spot = spots[i] as Point
      const dx = x - spot.x
      const dy = y - spot.y
      const away = Math.hypot(dx, dy) || 1
      const most = reach * Math.min(away / far, 1)
      return `translate(${((dx / away) * most).toFixed(1)}px,${((dy / away) * most).toFixed(1)}px)`
    })
    const now = moves.join()
    if (now !== looked) {
      looked = now
      eyes.forEach((eye, i) => {
        eye.style.transform = moves[i] as string
      })
    }
    if (face.hasAttribute('data-lihat') !== bebas) face.toggleAttribute('data-lihat', bebas)
  }

  return {
    id: 'catatberkas-akhir',
    cincin: '#0a0a0b',
    jari: 'tahan',
    kendali: { peran: 'button', nama: place.dataset.kata ?? '' },
    stasiun(ukuran) {
      const { istirahat, kotak, tinggi } = ukuran
      const box = kotak(face)
      spots = eyes.map((eye) => ({
        x: box.x + eye.offsetLeft + eye.offsetWidth / 2,
        y: box.y + eye.offsetTop + eye.offsetHeight / 2,
      }))
      reach = (eyes[0]?.offsetWidth ?? 1) * 0.5
      far = box.w * 0.6
      // The head is a thick bar with round ends; on a phone the ball rests in front of its cheek.
      const right = Math.min(box.x + box.w, istirahat.x - istirahat.r)
      const half = box.w * 0.18
      const row = box.y + half
      solids = [
        ...edge(ukuran),
        {
          jenis: 'batang',
          a: { x: box.x + half, y: row },
          b: { x: Math.max(right - half, box.x + half + 1), y: row },
          tebal: half * 2,
          kena: hit,
        },
        {
          jenis: 'kotak',
          x: box.x,
          y: row,
          w: Math.max(right - box.x, 1),
          h: Math.max(box.h - half, 1),
          kena: hit,
        },
      ]
      // The page can end before the place is high enough in the window.
      const end = 1 - window.innerHeight / tinggi
      return [
        {
          ...istirahat,
          pada: Math.min(saat(ukuran, 0.84), end - 0.01),
          sendiri: true,
          istirahat: true,
        },
      ]
    },
    rintangan: () => solids,
    /** Over to the face in one hop. */
    sentuh({ istirahat }) {
      const away = istirahat.x - (spots[1]?.x ?? 0)
      const up = 1500
      return { vx: -away / ((2 * up) / 3000) / 0.92, vy: -up }
    },
    tiap: look,
    dekat: look,
    keluar() {
      face.removeAttribute('data-lihat')
    },
    mendarat(speed) {
      if (speed > 0) blink()
    },
  }
}
