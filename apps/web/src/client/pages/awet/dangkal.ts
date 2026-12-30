/** Shallow water: the ball knocks on the junk, one bubble after the other. */
import type { Adegan, Hit, Ukuran } from '../../bola/scene'
import { pull } from '../../bola/spring'
import { ayunan, batasi, getar, kata, letak, selam } from './alat'
import { gelembung } from './gelembung'
import { tali } from './tali'

export function dangkal(): Adegan {
  const cord = tali()
  const junk = gelembung()
  const swing = ayunan()
  let home = { x: 0, y: 0, r: 1 }
  /** Top of the stage on the page, and of the window on the stage. */
  let stage = 0
  let top = 0
  let aim: ReturnType<typeof gelembung>['berikut']
  let struck = 0
  let page: number | undefined

  const name = () => {
    const next = junk.berikut
    if (!next) return kata('Munculin lagi sampahnya', 'Let the junk float up again')
    return next.dilihat
      ? kata(`Buang ${next.nama}`, `Throw away ${next.nama}`)
      : kata(`Lihat ${next.nama}`, `Look into ${next.nama}`)
  }

  function start() {
    swing.mulai()
    struck = 0
  }

  return {
    id: 'awet-dangkal',
    cincin: '#141512',
    bunyi: 'takik',
    kendali: {
      peran: 'button',
      get nama() {
        return name()
      },
    },

    stasiun(ukuran: Ukuran) {
      const { istirahat, kotak } = ukuran
      home = istirahat
      stage = letak('.awet-dangkal')
      junk.ukur(kotak)
      const { tiba, lepas } = selam(ukuran)
      return [
        { ...istirahat, pada: tiba, istirahat: true, benturan: { x: 0, y: -1 } },
        { ...istirahat, pada: lepas },
      ]
    },

    pegang() {
      aim = undefined
      junk.lemparanBaru()
    },
    sentuh() {
      start()
      junk.lemparanBaru()
      if (!junk.berikut) {
        junk.penuh()
        aim = undefined
        return { vx: 0, vy: -700 }
      }
      aim = junk.berikut
      return { vx: (aim.x - home.x) * 1.5, vy: (aim.y - home.y) * 1.5 - home.r * 4 }
    },
    lepas() {
      start()
      aim = undefined
      return false
    },

    terbang(ball, dt, ukuran) {
      let benturan: Hit | undefined
      if (aim && !struck) {
        // Straight for the next one, through the water.
        const x = { value: ball.x, speed: ball.vx }
        const y = { value: ball.y, speed: ball.vy }
        const spring = { stiffness: 110, damping: 13 }
        pull(x, aim.x, spring, dt)
        pull(y, aim.y, spring, dt)
        Object.assign(ball, { x: x.value, vx: x.speed, y: y.value, vy: y.speed })
      } else {
        const swung = swing.langkah(ball, ukuran, dt, top)
        if (struck) struck += dt
        if (swung.selesai || struck > 0.7) return swung
        benturan = swung.benturan
      }
      const knocked = junk.sentuh(ball, !struck || !aim, dt, aim)
      if (knocked) {
        const speed = Math.hypot(ball.vx, ball.vy)
        const [x, y] = [ball.x - knocked.x, ball.y - knocked.y]
        const away = Math.hypot(x, y) || 1
        const back = batasi(speed * 0.5, 260, 900)
        ball.vx = (x / away) * back
        ball.vy = (y / away) * back
        if (aim) struck = dt
        benturan = { speed, normal: { x: x / away, y: y / away } }
        getar()
      }
      return { benturan, selesai: false }
    },

    tiap(bola) {
      const scroll = cord.halaman()
      top = scroll - stage
      const { x, y, r, vx, keadaan, bebas } = bola
      if (keadaan !== 'dilempar') junk.sentuh(bola, bebas)
      if (page !== undefined && Math.abs(scroll - page) > 2 && Math.abs(scroll - page) < 200)
        junk.arus((scroll - page) * 0.9)
      page = scroll
      cord.ikat({ x, y: y - top, r, vx }, home.x, bebas ? home.y - y : 0)
    },
    keluar() {
      page = undefined
    },
  }
}
