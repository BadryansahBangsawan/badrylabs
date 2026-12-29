/** Scene 7: the ball hops from row to row; the row under it is the chosen one. */
import gsap from 'gsap'
import type { Adegan, Ukuran } from '../bola/scene'

/** When the ball leaves for each row, in screens. The drawn row keeps it the longest. */
const PADA = [-0.5, 0.1, 0.86, 0.98, 1.1]

/** The picture hangs askew on a laptop, see `lain.css`. */
const TILT = -5

export function lain(pindah: () => void): Adegan {
  const english = document.documentElement.lang === 'en'
  const list = document.querySelector('.lain [data-daftar]') as HTMLElement
  const rows = [...list.querySelectorAll<HTMLElement>('[data-baris]')].map((li) => ({
    li,
    input: li.querySelector('input') as HTMLInputElement,
    name: li.querySelector('.nama') as HTMLElement,
    // GSAP takes over the CSS place of what it moves, so it moves the label around the name.
    label: li.querySelector('label') as HTMLElement,
    text: li.querySelector<HTMLElement>('.isi-proyek'),
    proof: li.querySelector<HTMLElement>('[data-bukti]'),
  }))
  type Row = (typeof rows)[number]
  let chosen = rows.findIndex(({ input }) => input.checked)
  /** The visitor chose a row: it stands in for the row of this part of the scroll. */
  let choice: { part: number; row: number } | undefined
  let part = 0
  let here = false
  let wide = true
  let pointer: { x: number; y: number } | undefined

  /** Shows a row; what belongs to it swings in from the side the ball came from. */
  function show(to: number, still = false) {
    if (to === chosen) return
    const from = chosen
    chosen = to
    const [old, now] = [rows[from] as Row, rows[to] as Row]
    // Where they are seen now, also halfway through a movement.
    const moving = (element: Element, axis: 'x' | 'y') => Number(gsap.getProperty(element, axis))
    const before = rows.map(({ li }) => li.offsetTop + moving(li, 'y'))
    const texts = [old.text, now.text].map((text) => ({
      text,
      x: text ? text.offsetLeft + moving(text, 'x') : 0,
    }))
    now.input.checked = true
    if (still) return
    const side = Math.sign(to - from)
    rows.forEach(({ li }, i) => {
      const moved = (before[i] as number) - li.offsetTop
      if (moved)
        gsap.fromTo(
          li,
          { y: moved },
          { y: 0, duration: 0.42, ease: 'power3.out', overwrite: 'auto', clearProps: 'transform' },
        )
    })
    const spring = {
      duration: 0.75,
      ease: 'elastic.out(1, 0.55)',
      overwrite: true,
      transformOrigin: '0 50%',
    }
    // Names make room for the ball, and close up behind it.
    const room = Number.parseFloat(getComputedStyle(now.name).translate)
    gsap.fromTo(now.label, { scale: 0.82, x: -room * 0.82 }, { scale: 1, x: 0, ...spring })
    gsap.fromTo(
      old.label,
      { scale: 1.18, x: room },
      {
        scale: 1,
        x: 0,
        duration: 0.32,
        ease: 'power2.inOut',
        transformOrigin: '0 50%',
        overwrite: true,
      },
    )
    for (const { text, x } of texts) {
      // On a phone only the chosen row has one, so it has no place to come from.
      if (text?.offsetParent)
        gsap.fromTo(text, { x: wide ? x - text.offsetLeft : 60 }, { x: 0, ...spring })
    }
    if (old.proof && wide) swingOut(old, side)
    if (now.proof) swingIn(now.proof, side)
    now.li.classList.remove('pergi')
  }

  function swingIn(proof: HTMLElement, side: number) {
    const [picture, caption] = proof.children as unknown as [HTMLElement, HTMLElement]
    const tilt = wide ? TILT : 0
    gsap.fromTo(
      picture,
      { x: innerWidth * 0.55, y: -innerHeight * 0.3 * side },
      { x: 0, y: 0, duration: 0.6, ease: 'power3.out', overwrite: true },
    )
    gsap.fromTo(
      picture,
      { rotation: tilt + 38 * side },
      { rotation: tilt, duration: 1.1, ease: 'elastic.out(1, 0.5)', clearProps: 'all' },
    )
    gsap.fromTo(
      caption,
      { x: innerWidth * 0.5, y: 0 },
      { x: 0, duration: 0.8, delay: 0.1, ease: 'back.out(1.3)', overwrite: true },
    )
  }

  function swingOut({ li, proof }: Row, side: number) {
    if (!proof) return
    li.classList.add('pergi')
    gsap.to(proof.children, {
      x: innerWidth * 0.55,
      y: innerHeight * 0.3 * side,
      rotation: 30 * side,
      duration: 0.34,
      ease: 'power2.in',
      overwrite: true,
      onComplete: () => {
        li.classList.remove('pergi')
        gsap.set(proof.children, { clearProps: 'all' })
      },
    })
  }

  /** The one moment of impact of this scene, with its speed. */
  function land(row: number, speed: number) {
    if (speed === 0) return
    const weight = Math.min(speed / 900, 1.5)
    const spring: gsap.TweenVars = {
      y: 0,
      duration: 0.8,
      ease: 'elastic.out(1.1, 0.34)',
      overwrite: 'auto',
      clearProps: 'transform',
    }
    for (const [at, depth] of [
      [row, 9],
      [row - 1, 3],
      [row + 1, 3],
    ] as const) {
      const li = rows[at]?.li
      // After a jump of the page the ball is there at once: a row still on its way finishes first.
      if (!li || Math.abs(Number(gsap.getProperty(li, 'y'))) > 12) continue
      gsap.fromTo(li, { y: depth * weight }, spring)
    }
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8)
  }

  function choose(row: number) {
    choice = { part, row }
    pindah()
  }

  // The page moving under a still mouse also sends events; only a hand moves the mouse itself.
  list.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || event.buttons) return
    const { clientX: x, clientY: y } = event
    const moved = pointer && Math.hypot(x - pointer.x, y - pointer.y) > 1
    pointer = { x, y }
    const row = rows.findIndex(({ li }) => li.contains(event.target as Node))
    if (moved && row >= 0 && row !== chosen) choose(row)
  })
  list.addEventListener('change', (event) => {
    const row = rows.findIndex(({ input }) => input === event.target)
    // The page chose nothing yet: the row is shown when the ball sets off for it.
    if (rows[chosen]) (rows[chosen] as Row).input.checked = true
    choice = { part, row }
    // Without the ball here nothing else would show it.
    setTimeout(() => row !== chosen && show(row))
  })

  /** Place of the ball in a row while that row is the chosen one. */
  function places({ kotak }: Ukuran) {
    const station = list.querySelector('[data-stasiun]') as HTMLElement
    const all = rows.map((_, i) => {
      list.style.setProperty('--baris', String(i))
      const { x, y, w, h } = kotak(station)
      return { x: x + w / 2, y: y + h / 2, r: w / 2 }
    })
    list.style.removeProperty('--baris')
    return all
  }

  return {
    id: 'lain',
    cincin: '#0a0a0b',
    jari: 'tahan',
    lompat: true,
    kendali: {
      peran: 'slider',
      nama: english ? 'Move the ball to another project' : 'Pindahkan bola ke proyek lain',
      titik: (_, { istirahat }) => istirahat,
      arti: () => (rows[chosen] as Row).input.value,
      tetap: {
        dari: 1,
        sampai: rows.length,
        langkah: 1,
        nilai: () => chosen + 1,
        pilih: (value) => {
          choice = { part, row: value - 1 }
        },
      },
    },

    stasiun(ukuran) {
      wide = ukuran.lebar > ukuran.tinggi
      const spots = places(ukuran)
      const at = (i: number) => {
        const row = choice?.part === i ? choice.row : i
        return { row, spot: spots[row] as (typeof spots)[number] }
      }
      const stations = PADA.slice(0, rows.length).flatMap((pada, i) => {
        const { row, spot } = at(i)
        const end = i + 1 < rows.length ? (PADA[i + 1] as number) - 0.01 : ukuran.tahan
        return [
          {
            ...spot,
            pada,
            lewat: i === 0 ? ('jatuh' as const) : ('lompat' as const),
            sendiri: true,
            istirahat: i === 1,
            tuju: () => {
              part = i
              show(row)
            },
            tiba: (speed: number) => land(row, speed),
          },
          { ...spot, pada: end },
        ]
      })
      return stations
    },

    // A tap sends it on to the next row, a slow hand puts it down on the nearest one.
    sentuh() {
      choice = { part, row: (chosen + 1) % rows.length }
      return undefined
    },
    keluar() {
      here = false
    },
    masuk() {
      here = true
    },
    // Until the ball comes the first row waits for it.
    pergi() {
      if (!here && !choice) show(0, true)
    },
    lepas({ y, vx, vy }, ukuran) {
      if (Math.hypot(vx, vy) > 700) return false
      const away = places(ukuran).map((spot) => Math.abs(spot.y - y))
      choice = { part, row: away.indexOf(Math.min(...away)) }
      return true
    },
  }
}
