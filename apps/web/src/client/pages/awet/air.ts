/** The surface that cuts the title in two: its height is the charge limit. */
import { BATAS } from '../../../pages/awet/isi'
import { cari } from './alat'

/** Shows a limit where it is drawn; the script of the motion adds the movement to it. */
export function batasAir() {
  const section = cari('.awet-mula')
  const digits = cari('[data-persen]')
  let limit = BATAS.awal
  return {
    get nilai() {
      return limit
    },
    tulis(percent: number) {
      const text = String(percent)
      if (digits.textContent !== text) digits.textContent = text
    },
    pilih(percent: number) {
      limit = Math.min(Math.max(percent, BATAS.rendah), BATAS.tinggi)
      section.style.setProperty('--batas', String(limit))
      this.tulis(limit)
    },
  }
}
