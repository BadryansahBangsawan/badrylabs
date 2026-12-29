/** Scene 6: the ball leaps to its place and rests. */
import { type Adegan, leapIn } from '../bola/scene'

export const awet = (): Adegan => ({
  id: 'awet',
  cincin: '#ffffff',
  stasiun: leapIn,
})
