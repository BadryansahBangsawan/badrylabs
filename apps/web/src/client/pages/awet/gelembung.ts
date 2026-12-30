/** The junk that floats: a first knock shows what is in it, a second one throws it away. */
import { gb, SAMPAH, SEMUA } from '../../../pages/awet/isi'
import { putar } from '../../bola/putar'
import { bunyi } from '../../bunyi'
import { AIR, bahasa, batasi, butiran, cari, getar, kata, TENANG } from './alat'

interface Gelembung {
  tempat: HTMLElement
  tombol: HTMLButtonElement
  nama: string
  isi: string
  besar: number
  dilihat: boolean
  hilang: boolean
  /** Middle and radius on the stage, and how far it has been pushed from there. */
  x: number
  y: number
  r: number
  dx: number
  dy: number
  vx: number
  vy: number
  /** The ball touches it now. */
  tersentuh: boolean
  /** Looked at in this same throw: it can only be thrown away in the next one. */
  baru: boolean
}

export function gelembung() {
  const stage = cari('.awet-dangkal > .lantai')
  const total = cari('[data-sisa]')
  const second = cari('[data-ngapung]')
  const floats = second.textContent ?? ''
  const news = cari('.awet-dangkal [data-kabar]')
  const burst = butiran(stage, '#ffffff', 700)
  let rest = SEMUA
  let frame = 0

  const all: Gelembung[] = SAMPAH.map(({ id, gb: besar, nama, isi }) => {
    const tombol = cari<HTMLButtonElement>(`[data-gelembung="${id}"]`)
    return {
      tempat: tombol.parentElement as HTMLElement,
      tombol,
      nama: nama[bahasa],
      isi: isi[bahasa],
      besar,
      dilihat: false,
      hilang: false,
      x: 0,
      y: 0,
      r: 1,
      dx: 0,
      dy: 0,
      vx: 0,
      vy: 0,
      tersentuh: false,
      baru: false,
    }
  })

  /** The sum in the title runs to `to`. */
  function count(to: number) {
    const from = rest
    rest = to
    cancelAnimationFrame(frame)
    const write = (tenths: number) => {
      total.textContent = gb(tenths, bahasa)
    }
    second.textContent = to === 0 ? kata('udah bersih', 'all clear') : floats
    if (TENANG) {
      write(to)
      return
    }
    const start = performance.now()
    const step = (now: number) => {
      const t = batasi((now - start) / 520, 0, 1)
      write(Math.round(from + (to - from) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  const run = putar((dt) => {
    let moving = false
    for (const one of all) {
      if (one.hilang || (one.dx === 0 && one.dy === 0 && one.vx === 0 && one.vy === 0)) continue
      // Small ones are lighter: they give way sooner and come back sooner.
      const quick = batasi(70 / one.r, 0.6, 1.8)
      for (let left = dt; left > 1e-6; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240)
        one.vx += (-one.dx * AIR.stiffness * quick - one.vx * 5.4) * h
        one.vy += (-one.dy * AIR.stiffness * quick - one.vy * 5.4) * h
        // It gives way, but it does not leave.
        one.dx = batasi(one.dx + one.vx * h, -one.r * 0.6, one.r * 0.6)
        one.dy = batasi(one.dy + one.vy * h, -one.r * 0.6, one.r * 0.6)
      }
      if (Math.hypot(one.dx, one.dy) < 0.3 && Math.hypot(one.vx, one.vy) < 3)
        Object.assign(one, { dx: 0, dy: 0, vx: 0, vy: 0 })
      else moving = true
      one.tempat.style.transform =
        one.dx || one.dy ? `translate3d(${one.dx.toFixed(1)}px,${one.dy.toFixed(1)}px,0)` : ''
    }
    return moving
  })

  function dress(one: Gelembung) {
    const { tombol, dilihat, nama, isi } = one
    tombol.toggleAttribute('data-dilihat', dilihat)
    const [label, hint] = [
      tombol.querySelector('[data-nama]'),
      tombol.querySelector('.hanya-suara'),
    ]
    if (label) label.textContent = dilihat ? isi : nama
    if (hint)
      hint.textContent = dilihat
        ? `, ${nama}, ${kata('buang', 'throw it away')}`
        : `, ${kata('lihat isinya', 'see what is inside')}`
  }

  const fade = (element: Element) => element.animate({ opacity: [0, 1] }, { duration: 120 })

  function look(one: Gelembung) {
    one.dilihat = true
    dress(one)
    news.textContent = `${one.nama}: ${one.isi}, ${gb(one.besar, bahasa)}`
    if (TENANG) fade(one.tombol)
    else
      one.tombol.animate(
        { transform: ['none', 'scale(1.07, .9)', 'scale(.96, 1.05)', 'none'] },
        { duration: 460, easing: 'ease-out' },
      )
  }

  function pop(one: Gelembung) {
    one.hilang = true
    const focused = document.activeElement === one.tombol
    const gone = () => {
      one.tombol.hidden = one.hilang
    }
    count(rest - one.besar)
    news.textContent =
      rest === 0
        ? kata('0 GB, udah bersih', '0 GB, all clear')
        : kata(`Sisa ${gb(rest, bahasa)}`, `${gb(rest, bahasa)} left`)
    bunyi('koin', 500 + one.r * 4)
    getar(14)
    if (TENANG) gone()
    else {
      one.tombol.animate(
        { transform: ['none', 'scale(1.1)'] },
        { duration: 80, easing: 'ease-out' },
      ).onfinish = () => {
        gone()
        if (one.hilang)
          burst({ x: one.x + one.dx, y: one.y + one.dy, r: one.r * 0.9 }, 14, one.r * 2.4)
      }
    }
    if (focused) {
      const next: HTMLElement | null =
        all.find(({ hilang }) => !hilang)?.tombol ??
        document.querySelector<HTMLElement>(TENANG ? '.awet-dangkal button[data-stasiun]' : '#bola')
      next?.focus({ preventScroll: true })
    }
  }

  function kena(one: Gelembung) {
    if (one.hilang) return
    if (one.dilihat) pop(one)
    else look(one)
  }

  for (const one of all) {
    one.tombol.addEventListener('click', () => {
      one.vy -= 90
      kena(one)
      run()
    })
  }

  return {
    ukur(kotak: (element: Element) => { x: number; y: number; w: number; h: number }) {
      for (const one of all) {
        if (one.hilang) continue
        const { x, y, w } = kotak(one.tempat)
        Object.assign(one, { x: x + w / 2 - one.dx, y: y + w / 2 - one.dy, r: w / 2 })
      }
    },
    /** The one the ball goes for: what was looked at goes first. */
    get berikut() {
      const left = all.filter(({ hilang }) => !hilang)
      return left.find(({ dilihat }) => dilihat) ?? left[0]
    },
    kena,
    /** A new grab or tap: what the last one showed may now be thrown away. */
    lemparanBaru() {
      for (const one of all) one.baru = false
    },
    /** Everything floats up again. */
    penuh() {
      all.forEach((one, i) => {
        Object.assign(one, { hilang: false, dilihat: false, dx: 0, dy: 0, vx: 0, vy: 0 })
        one.tempat.style.transform = ''
        one.tombol.hidden = false
        dress(one)
        if (TENANG) fade(one.tombol)
        else
          one.tombol.animate(
            { transform: [`translateY(${innerHeight}px) scale(.8)`, 'none'] },
            {
              duration: 900,
              delay: (all.length - 1 - i) * 90,
              easing: 'cubic-bezier(.2, 1.1, .4, 1)',
              fill: 'backwards',
            },
          )
      })
      count(SEMUA)
      news.textContent = `${gb(SEMUA, bahasa)}, ${floats}`
    },
    /**
     * The ball goes through the water: what is in its way gives way. With `memukul` a new touch
     * is a knock, on the bubble `hanya` alone when that is given. Returns the one it knocked.
     */
    sentuh(
      ball: { x: number; y: number; r: number; vx: number; vy: number },
      memukul: boolean,
      dt = 1 / 60,
      hanya?: Gelembung,
    ): Gelembung | undefined {
      let knocked: Gelembung | undefined
      let moving = false
      for (const one of all) {
        if (one.hilang) continue
        const x = one.x + one.dx - ball.x
        const y = one.y + one.dy - ball.y
        const away = Math.hypot(x, y) || 1
        const deep = one.r + ball.r - away
        if (deep <= 0) {
          if (deep < -4) one.tersentuh = false
          continue
        }
        const [nx, ny] = [x / away, y / away]
        const into = ball.vx * nx + ball.vy * ny
        // Heavy and soft: it takes some of the speed and is pressed aside.
        const give = batasi(60 / one.r, 0.35, 1)
        one.vx += (nx * deep * 60 + Math.max(into, 0) * nx * 6) * give * dt * 4
        one.vy += (ny * deep * 60 + Math.max(into, 0) * ny * 6) * give * dt * 4
        moving = true
        if (one.tersentuh) continue
        one.tersentuh = true
        if (memukul && !knocked && (!hanya || hanya === one)) {
          knocked = one
          if (one.baru) continue
          one.baru = !one.dilihat
          kena(one)
        }
      }
      if (moving) run()
      return knocked
    },
    /** The page went past them: the water takes them along, the small ones more. */
    arus(speed: number) {
      for (const one of all) one.vy += speed * batasi(60 / one.r, 0.4, 1.4)
      run()
    },
  }
}
