/** Scene 8: the ball leaps to its place and rests. */
import { type Adegan, leapIn } from '../bola/scene'

export const garis = (): Adegan => ({
  id: 'garis',
  cincin: '#ffffff',
  stasiun: leapIn,
})
