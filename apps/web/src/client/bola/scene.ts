import type { Bunyi } from '../bunyi'
import type { Point, Stasiun } from './path'
import type { Body, Hit, Solid } from './physics'
import type { State } from './state'

export type { Point, Stasiun } from './path'
export type { Body, Hit, Solid } from './physics'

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
  /** Pixels per second in the window. */
  vx: number
  vy: number
  /** Who moves it, see `state.ts`. */
  keadaan: State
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
      /** Steps from rest to 1, ten if left out. */
      langkah?: number
      /** The ball rests at the high end of the scale, so 1 is its lowest value. */
      terbalik?: boolean
      tetap?: Tetap
    }

/**
 * A slider whose value stays. The scene moves its `data-stasiun` with the value, and the ball goes
 * there; `titik` is not asked.
 */
export interface Tetap {
  dari: number
  sampai: number
  langkah: number
  nilai(): number
  pilih(nilai: number): void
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
  /** What the ball sounds like when it lands here; a ball on wood if left out. */
  bunyi?: Bunyi
  /** Colour of the ball here, ember if left out. */
  warna?: string
  /** Colour of the focus ring: the ink of the scene. */
  cincin?: string
  /** The scene gets the ball, the scene gives it away. */
  masuk?(): void
  keluar?(): void
  /** Speed the ball gets from a tap, Enter or Space; nothing if it goes to its station or stays. */
  sentuh?(ukuran: Ukuran): { vx: number; vy: number } | undefined
  /** A hand takes the ball. */
  pegang?(): void
  /** The hand lets go after more than a tap; true if the ball goes to its station, not flying. */
  lepas?(bola: Point & { vx: number; vy: number }, ukuran: Ukuran): boolean
  /** The browser took the finger to scroll the page, or the finger went past the end. */
  batal?(): void
  /**
   * Where the ball may be while the hand is at `tangan`. `sisa` is how far a finger went past the
   * end of the control: from there on the finger scrolls the page.
   */
  batasi?(tangan: Point, ukuran: Ukuran): Point & { sisa?: number }
  /** Moves a ball that was let go, in stage pixels, instead of the engine. */
  terbang?(bola: Body, dt: number, ukuran: Ukuran): Terbang
  /** The ball only moves along this line here: the point of the line that belongs to a point. */
  rel?(titik: Point, ukuran: Ukuran): Point
  /** A moved station is reached in an arc; the ball slides there if left out. */
  lompat?: boolean
  /**
   * What a finger on the ball may do besides taking it. `datar`: up and down scrolls the page.
   * `tahan`: a quick swipe up or down scrolls it, a finger that waits a moment takes the ball.
   * Left out: `touch-action` in the CSS of the scene decides.
   */
  jari?: 'datar' | 'tahan'
  /** Every frame the ball moves here. Write `transform` only, read nothing from the page. */
  tiap?(bola: Bola, ukuran: Ukuran): void
  /** Every frame the ball is on its way between this scene and the one that has it now. */
  dekat?(bola: Bola, ukuran: Ukuran): void
  /**
   * The ball reached its resting place: show the result. Speed 0 means nobody saw it land (the page
   * was opened or jumped past here): show the result without a movement.
   */
  mendarat?(kecepatan: number): void
  /** The ball was taken away, or the visitor scrolled back to before the landing. */
  pergi?(): void
}

export interface Terbang {
  benturan?: Hit
  /** It has come to rest, or close enough to go home. */
  selesai: boolean
  /** The scene has moved its station to where the ball lies now. */
  menetap?: boolean
}

/** A scene without a behaviour of its own: the ball leaps to its resting place and stays. */
export function leapIn({ istirahat, tahan }: Ukuran): Stasiun[] {
  return [
    { ...istirahat, pada: -0.1, lewat: 'lompat', benturan: { x: 0, y: -1 }, istirahat: true },
    { ...istirahat, pada: Math.max(tahan, 0) },
  ]
}
