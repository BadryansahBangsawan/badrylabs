const offset = 7 * 3_600_000

/** The WIB calendar day of a moment, as `YYYY-MM-DD`. */
export const wibDay = (at: Date) => new Date(at.getTime() + offset).toISOString().slice(0, 10)

/** `HH:MM` in WIB. */
export const wibClock = (at: Date) => new Date(at.getTime() + offset).toISOString().slice(11, 16)

export const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
