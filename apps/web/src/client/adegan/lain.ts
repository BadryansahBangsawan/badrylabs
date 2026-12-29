/** Scene 7: the ball leaps to its place and rests. */
import { type Adegan, leapIn } from '../bola/scene'

export const lain = (): Adegan => ({
  id: 'lain',
  cincin: '#0a0a0b',
  stasiun: leapIn,
})
