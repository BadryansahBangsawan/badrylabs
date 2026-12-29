/** Scene 4: the ball leaps to its place and rests. */
import { type Adegan, leapIn } from '../bola/scene'

export const berkas = (): Adegan => ({
  id: 'berkas',
  cincin: '#0a0a0b',
  stasiun: leapIn,
})
