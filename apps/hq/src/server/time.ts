/** Days are counted in WIB (UTC+7). */
export const wibDay = (at: number | Date = Date.now()) =>
  new Date(Number(at) + 7 * 3_600_000).toISOString().slice(0, 10)

/** The `length` WIB days that end today, oldest first. */
export const lastDays = (length: number, now = Date.now()) =>
  Array.from({ length }, (_, i) => wibDay(now - (length - 1 - i) * 86_400_000))
