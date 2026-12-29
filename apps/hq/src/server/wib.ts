const offset = 7 * 3_600_000
const local = (at: number | Date) => new Date(Number(at) + offset).toISOString()

/** The WIB calendar day of a moment, as `YYYY-MM-DD`. */
export const wibDay = (at: number | Date = Date.now()) => local(at).slice(0, 10)

/** `HH:MM` in WIB. */
export const wibClock = (at: number | Date) => local(at).slice(11, 16)

export const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

/** The `length` WIB days that end today, oldest first. */
export const lastDays = (length: number, now = Date.now()) =>
  Array.from({ length }, (_, i) => addDays(wibDay(now), i + 1 - length))
