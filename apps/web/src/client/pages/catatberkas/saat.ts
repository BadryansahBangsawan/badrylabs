import type { Ukuran } from '../../bola/scene'

/**
 * When the ball leaps to its place in a scene, in stages of scrolling as `Stasiun.pada` wants it:
 * once that place stands at `bagian` of the height of the window, or at the end of the page.
 */
export function saat({ istirahat, tinggi }: Ukuran, bagian: number): number {
  return (istirahat.y - bagian * window.innerHeight) / tinggi
}
