/**
 * /pairdraw for a visitor who asked for less motion: the same controls, each shows its result at
 * once and what changed fades in. No ball, no loop.
 */
import { kata } from '../../../pages/pairdraw/kata'
import type { Point } from '../../bola/scene'
import { bunyi } from '../../bunyi'
import { Agen } from './agen'
import { Berkas } from './berkas'
import { Bingkai, kanvas } from './bingkai'
import { Ujung } from './ujung'

const cari = (id: string) => document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
const tempat = (section: HTMLElement) =>
  section.querySelector('button[data-stasiun]') as HTMLButtonElement

interface Seret {
  /** The control goes to a value from 0 at rest to 1. */
  nilai(nilai: number): void
  /** The control is at a distance from its place, in pixels. */
  geser(by: Point): void
  /** The hand lets go. */
  lepas(): void
  arti(nilai: number): string
}

/** Makes the button a slider for a pointer and for the keys. */
function geseran(button: HTMLButtonElement, { nilai, geser, lepas, arti }: Seret) {
  let value = 0
  let from: Point | undefined
  const choose = (to: number) => {
    value = Math.min(Math.max(Math.round(to * 10) / 10, 0), 1)
    nilai(value)
    button.setAttribute('aria-valuenow', String(value * 100))
    button.setAttribute('aria-valuetext', arti(value))
  }
  button.setAttribute('role', 'slider')
  button.setAttribute('aria-valuemin', '0')
  button.setAttribute('aria-valuemax', '100')
  button.setAttribute('aria-valuenow', '0')
  button.setAttribute('aria-valuetext', arti(0))
  button.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return
    button.setPointerCapture(event.pointerId)
    from = { x: event.clientX, y: event.clientY }
  })
  button.addEventListener('pointermove', ({ clientX, clientY }) => {
    if (from) geser({ x: clientX - from.x, y: clientY - from.y })
  })
  const home = () => {
    if (from) lepas()
    from = undefined
  }
  button.addEventListener('pointerup', home)
  button.addEventListener('pointercancel', home)
  button.addEventListener('keydown', (event) => {
    const to = {
      ArrowUp: value + 0.1,
      ArrowRight: value + 0.1,
      ArrowDown: value - 0.1,
      ArrowLeft: value - 0.1,
      Home: 0,
      End: 1,
    }[event.key]
    if (to === undefined) return
    event.preventDefault()
    choose(to)
  })
}

function mula() {
  const section = cari('pairdraw-mula')
  const stage = section.firstElementChild as HTMLElement
  const button = tempat(section)
  const bingkai = new Bingkai(section)
  const measure = () => {
    const from = stage.getBoundingClientRect()
    const box = (section.querySelector('[data-jendela]') as Element).getBoundingClientRect()
    bingkai.ukur(
      { x: box.x - from.x, y: box.y - from.y, w: box.width, h: box.height },
      from.width,
      from.height,
    )
    const at = button.getBoundingClientRect()
    return { x: at.x - from.x + at.width / 2, y: at.y - from.y + at.height / 2 }
  }
  measure()
  addEventListener('resize', measure, { passive: true })
  kanvas(section, bingkai)
  geseran(button, {
    nilai(value) {
      const home = measure()
      const reach = bingkai.jangkau(home)
      if (value === 0) return bingkai.hapus()
      bingkai.tarik(home, { x: home.x - reach.x * value, y: home.y - reach.y * value })
      bingkai.isi()
    },
    geser(by) {
      const home = measure()
      bingkai.tarik(home, { x: home.x + by.x, y: home.y + by.y })
    },
    lepas: () => bingkai.isi(),
    arti: () => (bingkai.ada ? `${kata().bingkai} ${bingkai.ukuran}` : kata().belumAda),
  })
}

function berkas() {
  const nama = new Berkas(cari('pairdraw-berkas'), () => false)
  nama.dengar((nilai) => {
    nama.pilih(nilai)
    bunyi('takik')
  })
  addEventListener('resize', () => nama.muat(), { passive: true })
}

function agen() {
  const section = cari('pairdraw-agen')
  const gambar = new Agen(section)
  const button = tempat(section)
  const send = () => gambar.gambar()
  gambar.dengar(send, () =>
    button.setAttribute('aria-label', `${kata().kirim}: ${gambar.perintah}`),
  )
  button.addEventListener('click', send)
}

function akhir() {
  const section = cari('pairdraw-akhir')
  const button = tempat(section)
  const ujung = new Ujung(section)
  const put = (at: Point) => {
    const { bidang, skala } = ujung
    ujung.gambar(at)
    button.style.transform = `translate(${(at.x - bidang.bola.x) * skala}px,${(at.y - bidang.bola.y) * skala}px)`
  }
  const rest = () => {
    ujung.ukur()
    ujung.tarik(false)
    put(ujung.bidang.bola)
  }
  rest()
  addEventListener('resize', rest, { passive: true })
  geseran(button, {
    nilai(value) {
      ujung.tarik(value > 0)
      put(ujung.denganTombol(value))
    },
    geser({ x, y }) {
      ujung.tarik(true)
      put({ x: ujung.bidang.bola.x + x / ujung.skala, y: ujung.bidang.bola.y + y / ujung.skala })
    },
    lepas: rest,
    arti: (value) => ujung.arti(ujung.denganTombol(value)),
  })
}

export function mulai() {
  mula()
  berkas()
  agen()
  akhir()
}
