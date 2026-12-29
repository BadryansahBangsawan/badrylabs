import type { Point, Stasiun } from './path'
import type { Solid } from './physics'

export type { Point, Stasiun } from './path'
export type { Solid } from './physics'

/** The stage of a scene as it was last measured; every length is in pixels of that stage. */
export interface Ukuran {
  lebar: number
  tinggi: number
  /** How many screens the stage holds. */
  tahan: number
  /** Centre and radius of the `data-stasiun` element: the ball at rest. */
  istirahat: Point & { r: number }
  /** Place of an element inside the stage. */
  kotak(element: Element): { x: number; y: number; w: number; h: number }
}

/** The ball in the coordinates of the stage. */
export interface Bola extends Point {
  r: number
  /** A hand holds it, or it flies after a throw. */
  bebas: boolean
}

export type Kendali =
  | { peran: 'button'; nama: string }
  | {
      peran: 'slider'
      nama: string
      /** Where the ball sits for a value from 0 (at rest) to 1. */
      titik(nilai: number, ukuran: Ukuran): Point
      /** What the value means, read out loud. */
      arti(nilai: number): string
    }

export interface Adegan {
  /** Value of `data-adegan` on the section. */
  id: string
  /** The stations, in the order the ball meets them. Exactly one has `istirahat`. */
  stasiun(ukuran: Ukuran): Stasiun[]
  /** What a thrown ball bounces off, besides the edges of the window. */
  rintangan?(ukuran: Ukuran): Solid[]
  /** What the ball is here for a keyboard and a screen reader; a button to push if left out. */
  kendali?: Kendali
  /** Colour of the ball here, ember if left out. */
  warna?: string
  /** Colour of the focus ring: the ink of the scene. */
  cincin?: string
  /** The scene gets the ball, the scene gives it away. */
  masuk?(): void
  keluar?(): void
  /** Speed the ball gets from a tap, Enter or Space. */
  sentuh?(ukuran: Ukuran): { vx: number; vy: number }
  /** Every frame the ball moves here. Write `transform` only, read nothing from the page. */
  tiap?(bola: Bola, ukuran: Ukuran): void
  /**
   * The ball reached its resting place: show the result. Speed 0 means nobody saw it land (the page
   * was opened or jumped past here): show the result without a movement.
   */
  mendarat?(kecepatan: number): void
  /** The ball was taken away, or the visitor scrolled back to before the landing. */
  pergi?(): void
}

/** A scene without a behaviour of its own: the ball leaps to its resting place and stays. */
export function leapIn({ istirahat, tahan }: Ukuran): Stasiun[] {
  return [
    { ...istirahat, pada: -0.1, lewat: 'lompat', benturan: { x: 0, y: -1 }, istirahat: true },
    { ...istirahat, pada: Math.max(tahan, 0) },
  ]
}
