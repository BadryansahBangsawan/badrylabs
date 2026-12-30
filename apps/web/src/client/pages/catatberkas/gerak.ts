/** What the ball does on /catatberkas: shutter, handle of the divider, press, and a friend. */
import type { Buat } from '../../bola/pasang'
import { akhir } from './akhir'
import { bayangan } from './bayangan'
import { mula } from './mula'
import { ukuran } from './ukuran'

export const adegan: Record<string, Buat> = {
  'catatberkas-mula': mula,
  'catatberkas-bayangan': bayangan,
  'catatberkas-ukuran': ukuran,
  'catatberkas-akhir': akhir,
}
