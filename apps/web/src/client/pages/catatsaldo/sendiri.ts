/** Each landing of the ball on the pile lets the next notification in, and it drops its transaction. */
import gsap from 'gsap'
import type { Kategori } from '../../../pages/catatsaldo/data'
import type { Adegan, Bola, Ukuran } from '../../bola/scene'
import { bunyi } from '../../bunyi'
import { jadi, jatuhkan, lamaLompat, lihat, lintasan, type Mesin } from './alat'
import { cari, lang, pesanan } from './isi'

export function sendiri(mesin: () => Mesin): Adegan {
  const pile = pesanan()
  const { section, list } = pile
  const lantai = section.firstElementChild as HTMLElement
  let ukuran: Ukuran | undefined
  let terakhir: Bola | undefined
  /** How many of the three have come; all of them once the scene has been seen. */
  let datang = 3
  /** The hops for the rest wait until the ball lies still. */
  let siap = false
  /** Waits above the pile for the landing of the ball. */
  let menunggu: { baru: HTMLElement; tua: HTMLElement; geser: number } | undefined
  let guncang = 0

  const cards = () => [...list.children] as HTMLElement[]

  function jatuh(card: HTMLElement) {
    const { pesan, jumlah } = card.dataset
    if (!ukuran || !pesan) return
    const { x, y, w, h } = ukuran.kotak(cari(card, '.pesan-ikon'))
    const { istirahat: rest } = ukuran
    jatuhkan(
      lantai,
      { x: x + w / 2, y: y + h / 2 },
      pesan as Kategori,
      Number(jumlah),
      rest.r * 0.8,
    )
  }

  function isi(card: HTMLElement) {
    jadi(card.dataset.pesan ?? '')
    pile.bacakan(card)
    bunyi('koin', 900)
  }

  /** The place on top opens and the card springs into it; the others make room. */
  function masuk(card: HTMLElement, others: HTMLElement[], y: number, below = 0) {
    // Whole from the first frame: words that fade in cannot be read meanwhile.
    gsap.fromTo(
      card,
      { y: y - 10, scale: 0.6, opacity: 1 },
      { y, scale: 1, duration: 0.5, ease: 'back.out(1.6)', overwrite: true },
    )
    if (others.length)
      gsap.to(others, { y: y + below, duration: 0.45, ease: 'back.out(1.3)', overwrite: true })
    isi(card)
    jatuh(card)
  }

  /** One more of the first three. */
  function satu() {
    if (datang >= 3) return
    const all = cards()
    const index = 2 - datang
    datang++
    const card = all[index]
    if (card) masuk(card, all.slice(index + 1), (all[0]?.offsetTop ?? 0) - card.offsetTop)
  }

  function semua() {
    datang = 3
    siap = false
    gsap.killTweensOf(cards())
    gsap.set(cards(), { clearProps: 'transform,opacity' })
    jadi(cards()[0]?.dataset.pesan ?? '')
  }

  /** The waiting one comes in and the oldest falls out below. */
  function tiba() {
    if (!menunggu) return
    const { baru, tua } = menunggu
    menunggu = undefined
    masuk(
      baru,
      cards().filter((card) => card !== baru && card !== tua),
      0,
    )
    gsap.to(tua, {
      y: 60,
      rotation: 3,
      opacity: 0,
      duration: 0.22,
      ease: 'power1.in',
      overwrite: true,
      onComplete: () => tua.remove(),
    })
  }

  function akhiri() {
    delete adegan.terbang
    tiba()
    while (datang < 3) satu()
  }

  const naik = (r: number) => ({ naik: 2.2 * r, lama: lamaLompat(2.2 * r) })

  const adegan: Adegan = {
    id: 'catatsaldo-sendiri',
    kendali: {
      peran: 'button',
      nama: lang === 'en' ? 'Let the next notification in' : 'Masukin notifikasi berikutnya',
    },

    stasiun(baru) {
      ukuran = baru
      // A longer message must not move the page below it.
      list.style.height = ''
      list.style.height = `${list.offsetHeight}px`
      const { istirahat: rest } = baru
      const di = lihat(baru, rest.y + rest.r + list.offsetHeight * 0.7, 0)
      return [
        {
          ...rest,
          pada: di,
          lewat: 'lompat',
          sendiri: true,
          istirahat: true,
          benturan: { x: 0, y: -1 },
        },
      ]
    },

    rintangan: ({ kotak }) =>
      cards().map((card) => ({
        jenis: 'kotak' as const,
        ...kotak(card),
        kena(speed: number) {
          // A ball thrown at a message shakes its transaction out of it.
          const now = performance.now()
          if (speed < 300 || now - guncang < 400) return
          guncang = now
          gsap.fromTo(
            card,
            { x: Math.sign(terakhir?.vx ?? 1) * 14, rotation: Math.sign(terakhir?.vx ?? 1) * 1.6 },
            { x: 0, rotation: 0, duration: 0.8, ease: 'elastic.out(1, 0.35)' },
          )
          isi(card)
          jatuh(card)
        },
      })),

    sentuh() {
      if (!ukuran) return undefined
      if (adegan.terbang) akhiri()
      const tua = list.lastElementChild as HTMLElement
      const others = cards()
      const before = others[0]?.offsetTop ?? 0
      Object.assign(tua.style, {
        position: 'absolute',
        inset: `${tua.offsetTop}px 0 auto`,
        zIndex: '-1',
      })
      const baru = pile.tambah()
      const geser = before - (others[0]?.offsetTop ?? 0)
      gsap.killTweensOf(others)
      gsap.set(others, { x: 0, y: (i) => (others[i] === tua ? 0 : geser), rotation: 0, opacity: 1 })
      gsap.set(baru, { opacity: 0 })
      menunggu = { baru, tua, geser }
      const { istirahat: rest } = ukuran
      adegan.terbang = lintasan([{ ke: rest, ...naik(rest.r), tiba: akhiri }])
      return { vx: 0, vy: 0 }
    },
    pegang: () => {
      if (adegan.terbang) akhiri()
    },
    keluar: () => {
      if (adegan.terbang || siap) akhiri()
      siap = false
    },

    tiap(bola) {
      terakhir = bola
      if (adegan.terbang && bola.keadaan !== 'dilempar') akhiri()
      if (!siap || bola.keadaan !== 'mengikuti' || !ukuran) return
      siap = false
      const { istirahat: rest } = ukuran
      adegan.terbang = lintasan([
        { ke: rest, ...naik(rest.r), tiba: satu },
        {
          ke: rest,
          ...naik(rest.r),
          tiba() {
            satu()
            delete adegan.terbang
          },
        },
      ])
      mesin().lepaskan()
    },

    mendarat(speed) {
      if (datang === 3) return
      if (speed === 0) return semua()
      if (datang > 0) return
      satu()
      siap = true
    },
    pergi() {
      // Only before the first visit: what has come stays.
      if (terakhir || datang < 3) return
      datang = 0
      gsap.set(cards(), { opacity: 0 })
    },
  }
  return adegan
}
