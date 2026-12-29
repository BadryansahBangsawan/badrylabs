/** Scene 5: the ball leaps to its place and rests. */
import { type Adegan, leapIn } from '../bola/scene'

export const pairdraw = (): Adegan => ({
  id: 'pairdraw',
  warna: '#ffffff',
  cincin: '#0a0a0b',
  stasiun: leapIn,
})
