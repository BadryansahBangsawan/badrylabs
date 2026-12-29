/** Scene 3: the ball leaps to its place and rests. */
import { type Adegan, leapIn } from '../bola/scene'

export const saldo = (): Adegan => ({
  id: 'saldo',
  cincin: '#ffffff',
  stasiun: leapIn,
})
