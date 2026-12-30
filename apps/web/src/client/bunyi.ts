/** What the scenes call at an impact. Silent until the visitor turns the sound on, see `suara.ts`. */

export type Bunyi = 'mendarat' | 'lempar' | 'koin' | 'rana' | 'takik' | 'sakelar'

let play: ((bunyi: Bunyi, laju: number) => void) | undefined

/** `laju` is the speed of the impact in pixels a second: a harder hit is louder. */
export const bunyi = (nama: Bunyi, laju = 900) => play?.(nama, laju)

export const pakai = (player: typeof play) => {
  play = player
}
