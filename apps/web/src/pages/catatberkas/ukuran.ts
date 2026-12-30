/** The sizes CatatBerkas offers, in KB, and what a photo of 2.4 MB becomes for each. */
export const PILIHAN = [200, 500, 1000] as const
export type Pilihan = (typeof PILIHAN)[number]
export const pilihanAwal: Pilihan = 200

/** The file before it is pressed, in KB. */
export const ASLI = 2400

/** Always under the chosen size, in KB. */
export const MENJADI: Record<Pilihan, number> = { 200: 198, 500: 486, 1000: 980 }

/** A size as a person reads it. */
export function tulis(kb: number, lang: string): string {
  if (kb < 1000 && kb !== MENJADI[1000]) return `${Math.round(kb)} KB`
  const mb = (kb / 1000).toFixed(kb === MENJADI[1000] ? 2 : 1)
  return `${lang === 'id' ? mb.replace('.', ',') : mb} MB`
}

const semua = (lang: string) =>
  Object.fromEntries(PILIHAN.map((satu) => [satu, tulis(MENJADI[satu], lang)])) as Record<
    Pilihan,
    string
  >

export const HASIL = { id: semua('id'), en: semua('en') }
