/** Scene 10: the ball leaps to its place and rests. */
import { type Adegan, leapIn } from '../bola/scene'

export const tutup = (): Adegan => ({
  id: 'tutup',
  cincin: '#f4f4f5',
  stasiun: leapIn,
})
