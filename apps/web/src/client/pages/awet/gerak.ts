/** What the ball does on /awet, from the surface to the floor. */
import type { Buat } from '../../bola/pasang'
import { dalam } from './dalam'
import { dangkal } from './dangkal'
import { dasar } from './dasar'
import { mula } from './mula'

export const adegan: Record<string, Buat> = {
  'awet-mula': mula,
  'awet-dangkal': dangkal,
  'awet-dalam': dalam,
  'awet-dasar': dasar,
}
