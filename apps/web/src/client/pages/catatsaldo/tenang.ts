/**
 * /catatsaldo for a visitor who asked for less motion: the ball stands still in each section and is
 * a button there, the same controls answer, and what changed fades in.
 */
import { baca } from '../../../pages/catatsaldo/baca'
import { berikutnya, type Kategori } from '../../../pages/catatsaldo/data'
import { bunyi } from '../../bunyi'
import { adeganDi, besar, butirBaru, cari, contoh, kabari, kolom, lang, pesanan } from './isi'
import { isiLubang, masukKata, tumpukan } from './tumpukan'

/** docs/motion.md: a change is a fade of 120 ms. */
const fade = (...elements: Element[]) => {
  for (const element of elements) element.animate({ opacity: [0, 1] }, { duration: 120 })
}

/** The ball at rest answers like the moving one. */
function tombol(section: HTMLElement, id: string, en: string, run: () => void) {
  const ball = cari(section, '[data-stasiun]')
  ball.setAttribute('role', 'button')
  ball.setAttribute('aria-label', lang === 'en' ? en : id)
  ball.tabIndex = 0
  ball.style.cursor = 'pointer'
  ball.addEventListener('click', run)
  ball.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    run()
  })
  return ball
}

const jadi = (ball: HTMLElement, ikon: Kategori) =>
  cari(ball, 'use').setAttribute('href', `#k-${ikon}`)

function ketik() {
  const field = kolom()
  let next = 0
  const catat = (line: string) => {
    const found = baca(line)
    if (!found) return
    field.hasil(found)
    jadi(ball, found.ikon)
    bunyi('takik')
    fade(field.teks, ball)
  }
  const ball = tombol(field.section, 'Ketik transaksi lain', 'Type another transaction', () => {
    field.tulis.value = contoh[next++ % contoh.length] as string
    field.gambar()
    fade(field.cermin)
    catat(field.tulis.value)
  })
  field.saatKirim(() => catat(field.tulis.value))
}

function sendiri() {
  const pile = pesanan()
  const ball = tombol(
    pile.section,
    'Masukin notifikasi berikutnya',
    'Let the next notification in',
    () => {
      pile.list.lastElementChild?.remove()
      const baru = pile.tambah()
      pile.bacakan(baru)
      jadi(ball, baru.dataset.pesan as Kategori)
      bunyi('koin')
      fade(baru, ball)
    },
  )
}

function lubang() {
  const section = adeganDi('lubang')
  const lantai = section.firstElementChild as HTMLElement
  const add = cari<HTMLButtonElement>(section, '[data-tambah]')
  let next = 0

  function tambah(place?: number) {
    const { offsetWidth: lebar, offsetHeight: tinggi } = lantai
    const { ikon, jumlah } = berikutnya[next++ % berikutnya.length] as (typeof berikutnya)[0]
    const own = cari(section, '[data-stasiun]')
    const half = own.offsetWidth / 2
    const r = half * besar(jumlah)
    const x = Math.min(Math.max(place ?? lebar * (0.2 + ((next * 0.37) % 0.6)), r), lebar - r)
    // It lies on the first ball it would meet on its way down.
    let y = tinggi - r
    const ember = { x: own.offsetLeft + half, y: own.offsetTop + half, r: half }
    for (const ball of [...isiLubang(section, lebar, tinggi), ember]) {
      const reach = r + ball.r
      const off = ball.x - x
      if (Math.abs(off) < reach) y = Math.min(y, ball.y - Math.sqrt(reach * reach - off * off))
    }
    const butir = butirBaru(ikon, r)
    butir.dataset.butir = ''
    Object.assign(butir.style, { left: `${x - lebar / 2 - r}px`, bottom: `${tinggi - y - r}px` })
    tumpukan(section).appendChild(butir)
    bunyi('koin')
    kabari(section, masukKata(jumlah, ikon === 'masuk'))
    fade(butir)
  }
  add.addEventListener('click', ({ detail, clientX }) => tambah(detail === 0 ? undefined : clientX))
  tombol(section, 'Jatuhin satu lagi', 'Drop one more', () => tambah())
}

export function mulai() {
  tombol(adeganDi('mula'), 'Turun ke kolom chat', 'Down to the chat field', () => {
    adeganDi('ketik').scrollIntoView()
  })
  ketik()
  sendiri()
  lubang()
}
