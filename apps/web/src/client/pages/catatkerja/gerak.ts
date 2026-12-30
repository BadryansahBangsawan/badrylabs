/** What the ball does in the scenes of /catatkerja. */
import type { Buat } from '../../bola/pasang'
import { gajian } from './gajian'
import { kasbon } from './kasbon'
import { masuk } from './masuk'
import { pulang } from './pulang'

export const adegan: Record<string, Buat> = {
  masuk,
  kasbon,
  pulang,
  gajian,
}
