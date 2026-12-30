/** Moves the scenes of /catatsaldo share. */
import gsap from 'gsap'
import type { Kategori } from '../../../pages/catatsaldo/data'
import { leapAt } from '../../bola/path'
import type { Bola, Point, Terbang, Ukuran } from '../../bola/scene'
import { besar, butirBaru } from './isi'

/** What a scene needs from the engine. */
export interface Mesin {
  hemat: boolean
  lepaskan(): void
  pergiKe(id: string): boolean
}

export const bola = document.querySelector('#bola') as HTMLElement

/** The ball becomes this transaction. */
export const jadi = (ikon: string) => {
  bola.dataset.isi = ikon
}

/** When a line of the stage stands this far above the lower edge of the window, as a `pada`. */
export const lihat = ({ tinggi }: Ukuran, y: number, sisa: number) =>
  (y + sisa * innerHeight - innerHeight) / tinggi

export interface Langkah {
  ke: Point
  lama: number
  /** Height of a leap over its start; without it the ball rolls. */
  naik?: number
  tiba?(): void
}

type Penerbang = (bola: Omit<Bola, 'keadaan' | 'bebas'>, dt: number) => Terbang

/** A few moves the ball makes by itself, one after the other. */
export function lintasan(langkah: Langkah[]): Penerbang {
  let index = 0
  let waktu = 0
  let dari: Point | undefined
  return (ball, dt) => {
    const satu = langkah[index]
    if (!satu) return { selesai: true }
    dari ??= { x: ball.x, y: ball.y }
    waktu += dt
    const t = Math.min(waktu / satu.lama, 1)
    const dx = satu.ke.x - dari.x
    const dy = satu.ke.y - dari.y
    const leaps = satu.naik !== undefined
    const share = leaps ? t : (1 - Math.cos(Math.PI * t)) / 2
    const x = dari.x + dx * share
    const y = dari.y + (leaps ? leapAt(Math.max(satu.naik ?? 0, -dy), dy, t) : dy * share)
    ball.vx = (x - ball.x) / dt
    ball.vy = (y - ball.y) / dt
    ball.x = x
    ball.y = y
    if (t < 1) return { selesai: false }
    const speed = Math.hypot(ball.vx, ball.vy)
    index++
    waktu = 0
    dari = undefined
    satu.tiba?.()
    if (index === langkah.length) Object.assign(ball, { vx: 0, vy: 0 })
    return {
      ...(leaps && { benturan: { speed, normal: { x: 0, y: -1 } } }),
      selesai: index === langkah.length,
    }
  }
}

/** Real gravity up to a height and down again to `dy` below the start. */
export const lamaLompat = (naik: number, dy = 0) =>
  (Math.sqrt(naik) + Math.sqrt(naik + dy)) / Math.sqrt(1500)

/** A transaction on its way to the pit. */
export interface Titipan {
  ikon: Kategori
  jumlah: number
  /** Share of the width at which it fell. */
  x: number
}

const antrean: Titipan[] = []
let penerima: (() => void) | undefined

/** The pit takes what has fallen so far, and hears of what comes later. */
export const ambil = (): Titipan | undefined => antrean.shift()
export const terima = (run: () => void) => {
  penerima = run
}

/** A transaction leaps out of a place of the stage and falls out of the section, into the pit. */
export function jatuhkan(
  lantai: HTMLElement,
  dari: Point,
  ikon: Kategori,
  jumlah: number,
  satuan: number,
) {
  const { offsetWidth: lebar, offsetHeight: tinggi } = lantai
  const r = satuan * besar(jumlah)
  const butir = butirBaru(ikon, r)
  Object.assign(butir.style, { left: `${dari.x - r}px`, top: `${dari.y - r}px`, zIndex: '2' })
  lantai.appendChild(butir)
  const geser = gsap.utils.random(-1.6, -0.5) * r
  const naik = 1.1 * r
  const turun = tinggi - dari.y + naik + 2 * r
  const atas = Math.sqrt(naik / 1500)
  const bawah = Math.sqrt(turun / 1500)
  gsap
    .timeline({
      onComplete() {
        butir.remove()
        antrean.push({ ikon, jumlah, x: (dari.x + geser) / lebar })
        penerima?.()
      },
    })
    .from(butir, { scale: 0.2, duration: 0.16, ease: 'back.out(2)' }, 0)
    .to(butir, { x: geser, rotation: -70, duration: atas + bawah, ease: 'none' }, 0)
    .to(butir, { y: -naik, duration: atas, ease: 'power1.out' }, 0)
    .to(butir, { y: turun - naik, duration: bawah, ease: 'power1.in' }, atas)
}
