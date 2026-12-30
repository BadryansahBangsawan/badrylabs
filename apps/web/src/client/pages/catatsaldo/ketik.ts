/**
 * The chat field: the ball falls into it, rolls over it and leaves the words behind, presses the
 * check and comes out below as that transaction.
 */
import gsap from 'gsap'
import { type Bacaan, baca } from '../../../pages/catatsaldo/baca'
import { leapOf } from '../../bola/path'
import type { Adegan, Bola, Point, Ukuran } from '../../bola/scene'
import { bunyi } from '../../bunyi'
import { jadi, jatuhkan, type Langkah, lihat, lintasan, type Mesin } from './alat'
import { contoh, kolom, lang } from './isi'

export function ketik(mesin: () => Mesin): Adegan {
  const field = kolom()
  const { section, tulis, cermin, kirim, teks } = field
  const lantai = section.firstElementChild as HTMLElement

  let ukuran: Ukuran | undefined
  /** Middle of each letter; `undefined` once the visitor writes. */
  let huruf: { element: HTMLElement; x: number }[] | undefined
  let tampil = -1
  let pita = { atas: 0, bawah: 0, kiri: 0 }
  let tombol = { x: 0, y: 0, r: 0 }
  let last = baca(tulis.value) as Bacaan
  let shown = true
  /** What the flight brings, applied also when a hand or the page ends it early. */
  let bawa: Bacaan | undefined
  /** The ball rolls through the field by itself. */
  let mengetik = false
  let berikut = 0
  let ditekan = 0

  field.gambar(true)

  /** Shows the letters the ball has passed. */
  function sampai(x: number) {
    if (!huruf) return
    const now = huruf.filter((one) => one.x < x).length
    if (now === tampil) return
    tampil = now
    huruf.forEach(({ element }, i) => {
      element.classList.toggle('belum', i >= now)
    })
    const words = cermin.querySelector('.nominal')
    const inside = huruf.filter(({ element }) => element.parentElement === words)
    words?.classList.toggle('belum', huruf.indexOf(inside.at(-1) as (typeof huruf)[0]) >= now)
    cermin.querySelector('.karet')?.classList.toggle('belum', now < huruf.length)
  }

  function ukurHuruf({ kotak }: Ukuran) {
    huruf = [...cermin.querySelectorAll<HTMLElement>('span > span')].map((element) => {
      const { x, w } = kotak(element)
      return { element, x: x + w / 2 }
    })
    tampil = -1
  }

  /** The words belong to the visitor from here on. */
  function lepas() {
    if (!huruf) return
    sampai(Number.POSITIVE_INFINITY)
    huruf = undefined
  }

  function muncul(yes: boolean, now = false) {
    if (shown === yes) return
    shown = yes
    gsap.to(teks, {
      opacity: yes ? 1 : 0,
      scale: yes ? 1 : 0.8,
      x: yes ? 0 : -24,
      duration: now ? 0 : yes ? 0.45 : 0.15,
      ease: yes ? 'back.out(1.7)' : 'power2.in',
      overwrite: true,
    })
  }

  /** The ball is this transaction now. */
  function catat(found: Bacaan) {
    last = found
    jadi(found.ikon)
    field.hasil(found)
    muncul(false, true)
    muncul(true)
  }

  function tekan() {
    ditekan = performance.now()
    bunyi('takik')
    gsap.fromTo(
      kirim,
      { scale: 0.8 },
      { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)', clearProps: 'transform' },
    )
  }

  const melompat = (dari: Point, ke: Point, r: number): Langkah => {
    const { up, time } = leapOf(ke.y - dari.y, r, false)
    return { ke, lama: time, naik: up }
  }

  function terbang(steps: Langkah[], found: Bacaan) {
    if (!ukuran) return
    const { istirahat: rest } = ukuran
    // The transaction it was until now drops into the pit.
    if (shown) jatuhkan(lantai, rest, last.ikon, last.jumlah, rest.r * 0.5)
    muncul(false)
    jadi('')
    bawa = found
    adegan.terbang = lintasan(steps)
  }

  function akhiri() {
    delete adegan.terbang
    mengetik = false
    if (huruf) sampai(Number.POSITIVE_INFINITY)
    if (bawa) catat(bawa)
    bawa = undefined
  }

  field.saatKirim((found) => {
    lepas()
    if (!ukuran || !terakhir || terakhir.keadaan !== 'mengikuti' || !diam) {
      tekan()
      catat(found)
      return
    }
    const { istirahat: rest } = ukuran
    terbang(
      [
        { ...melompat(rest, tombol, rest.r), tiba: tekan },
        { ...melompat(tombol, rest, rest.r), tiba: akhiri },
      ],
      found,
    )
    mesin().lepaskan()
  })
  tulis.addEventListener('focus', () => {
    lepas()
    field.gambar()
  })
  tulis.addEventListener('blur', () => field.gambar())

  let terakhir: Bola | undefined
  /** The ball lies in its place here. */
  let diam = false

  const adegan: Adegan = {
    id: 'catatsaldo-ketik',
    cincin: '#ffffff',
    kendali: {
      peran: 'button',
      nama: lang === 'en' ? 'Type another transaction' : 'Ketik transaksi lain',
    },

    stasiun(baru) {
      ukuran = baru
      const box = baru.kotak(cermin.parentElement?.parentElement as Element)
      const button = baru.kotak(kirim)
      const r = box.h * 0.28
      tombol = { x: button.x + button.w / 2, y: box.y + box.h / 2, r }
      pita = { atas: box.y - r, bawah: box.y + box.h + r, kiri: box.x + r * 1.5 }
      if (huruf || !terakhir) ukurHuruf(baru)
      const { istirahat: rest, tinggi } = baru
      const mulai = lihat(baru, box.y + box.h, 0.16)
      const ujung = mulai + (0.16 * innerHeight) / tinggi
      const di = Math.max(ujung + 0.025, lihat(baru, rest.y + rest.r, 0.04))
      return [
        {
          x: pita.kiri,
          y: tombol.y,
          r,
          pada: mulai,
          lewat: 'jatuh',
          sendiri: true,
          singgah: true,
          benturan: { x: 0, y: -1 },
        },
        { ...tombol, pada: ujung, tiba: tekan },
        { ...rest, pada: di, lewat: 'lompat', sendiri: true, istirahat: true },
      ]
    },

    rintangan({ kotak }) {
      const { x, y, w, h } = kotak(kirim.parentElement as Element)
      return [
        {
          jenis: 'kotak',
          x,
          y,
          w,
          h,
          kena() {
            // Thrown at the check: that sends the line too.
            const found = baca(tulis.value)
            if (!terakhir || !found || performance.now() - ditekan < 500) return
            if (Math.abs(terakhir.x - tombol.x) > tombol.r + terakhir.r) return
            lepas()
            tekan()
            catat(found)
          },
        },
      ]
    },

    sentuh() {
      const line = contoh[berikut++ % contoh.length] as string
      const found = baca(line)
      if (!ukuran || !found) return undefined
      if (bawa) akhiri()
      tulis.value = line
      tulis.scrollLeft = 0
      field.gambar(true)
      ukurHuruf(ukuran)
      sampai(0)
      const { istirahat: rest } = ukuran
      const start = { x: pita.kiri, y: tombol.y }
      terbang(
        [
          { ...melompat(rest, start, rest.r), tiba: () => (mengetik = true) },
          {
            ke: tombol,
            lama: 0.35 + line.length * 0.028,
            tiba() {
              tekan()
              mengetik = false
            },
          },
          { ...melompat(tombol, rest, rest.r), tiba: akhiri },
        ],
        found,
      )
      return { vx: 0, vy: 0 }
    },
    pegang() {
      if (adegan.terbang) akhiri()
    },
    keluar() {
      if (adegan.terbang) akhiri()
      diam = false
    },

    tiap(bola) {
      terakhir = bola
      if (adegan.terbang && bola.keadaan !== 'dilempar') akhiri()
      // Only a ball that rolls here writes; one that flies over the words leaves them alone.
      if (!mengetik && bola.keadaan !== 'mengikuti') return
      if (bola.y > pita.atas && bola.y < pita.bawah) sampai(bola.x)
    },

    mendarat(speed) {
      diam = true
      if (bawa) return
      if (huruf) sampai(Number.POSITIVE_INFINITY)
      if (shown) return
      field.hasil(last)
      jadi(last.ikon)
      muncul(true, speed === 0)
    },
    pergi() {
      diam = false
      const { keadaan } = terakhir ?? {}
      if (bawa || keadaan === 'dipegang' || keadaan === 'dilempar' || keadaan === 'pulang') return
      muncul(false, !keadaan)
      if (!keadaan) return sampai(0)
      jadi('')
    },
  }
  return adegan
}
