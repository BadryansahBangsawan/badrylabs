/** Scene 9: the ball leaps to its place and rests. Its colours follow the chosen step, see `shell.css`. */
import { type Adegan, leapIn } from '../bola/scene'

export const sakelar = (): Adegan => ({
  id: 'sakelar',
  stasiun: leapIn,
})
