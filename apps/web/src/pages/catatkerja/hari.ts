/** The day of the page. The people are invented; the sums are those CatatKerja would make. */

/** Minutes since midnight, written as the page writes them: 07.54. */
export const jamKe = (menit: number) =>
  [Math.floor(menit / 60), Math.floor(menit % 60)]
    .map((satu) => String(satu).padStart(2, '0'))
    .join('.')

/** Clocked in and out, in minutes since midnight. */
export const HARI = [
  { nama: 'Yoga', dari: 474, sampai: 1022 },
  { nama: 'Rani', dari: 415, sampai: 966 },
  { nama: 'Dedi', dari: 492, sampai: 1032 },
  { nama: 'Sinta', dari: 426, sampai: 725 },
]

/** Three advances, the newest first: CatatKerja takes the oldest first. Days of December. */
export const KASBON = { jumlah: 200_000, hari: [5, 3, 1] }

/** Base pay, two jobs, and all open advances: CatatKerja takes as much as the pay allows. */
export const SLIP = [3_000_000, 250_000, -KASBON.jumlah * KASBON.hari.length]

export const rupiah = (jumlah: number) =>
  `${jumlah < 0 ? '−' : ''}Rp ${Math.abs(jumlah)
    .toString()
    .replace(/\B(?=(\d{3})+$)/g, '.')}`
