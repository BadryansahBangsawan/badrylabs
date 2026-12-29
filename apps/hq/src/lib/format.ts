const DAY_MS = 86_400_000
const WIB_MS = 7 * 3_600_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
export const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const whole = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 })
const one = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('id-ID', { style: 'percent', maximumFractionDigits: 2 })

export const formatCount = (value: number) => whole.format(value)
export const formatDecimal = (value: number) => one.format(value)
export const formatPercent = (ratio: number) => percent.format(ratio)

/** For places without room for every digit: 12.480 stays, 128.450 becomes 128 rb. */
export function formatShort(value: number): string {
  if (value < 100_000) return whole.format(value)
  if (value < 1_000_000) return `${whole.format(Math.floor(value / 1000))} rb`
  if (value < 1_000_000_000) return `${one.format(value / 1_000_000)} jt`
  return `${one.format(value / 1_000_000_000)} M`
}

/** A quota speaks one unit on both sides: 0,4 jt dari 10 jt. */
export function formatRequests(value: number): string {
  return value < 100_000 ? whole.format(value) : `${one.format(value / 1_000_000)} jt`
}

const BYTE_UNITS = [
  ['TB', 1e12],
  ['GB', 1e9],
  ['MB', 1e6],
  ['KB', 1e3],
] as const

export function formatBytes(bytes: number): string {
  for (const [unit, size] of BYTE_UNITS) {
    if (bytes >= size) return `${one.format(bytes / size)} ${unit}`
  }
  return `${bytes} B`
}

/** `2026-12-09` becomes `9 Des`. */
export function formatDay(date: string): string {
  const [, month, day] = date.split('-').map(Number) as [number, number, number]
  return `${day} ${MONTHS[month - 1]}`
}

/** The calendar day in WIB, which is how every number is counted. */
export const wibDay = (ms: number) => new Date(ms + WIB_MS).toISOString().slice(0, 10)

/** The day a number runs to, told only when that is not today. */
export const olderDay = (date: string | undefined, generatedAt: string) =>
  date && date < wibDay(Date.parse(generatedAt)) ? formatDay(date) : null

/** For a sentence that goes on: `Kemarin` becomes `kemarin`, `9 Des` stays. */
export const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

export function formatAgo(at: string, now: number): string {
  const then = Date.parse(at)
  const minutes = Math.max(0, Math.floor((now - then) / 60_000))
  if (minutes < 1) return 'Baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const days = Math.round((Date.parse(wibDay(now)) - Date.parse(wibDay(then))) / DAY_MS)
  if (days === 0) return `${Math.floor(minutes / 60)} jam lalu`
  return days === 1 ? 'Kemarin' : formatDay(wibDay(then))
}

/** The day only: `Hari ini`, `Kemarin`, `3 hari lalu`, and the date after a month. */
export function formatDaysAgo(at: string, now: number): string {
  const day = wibDay(Date.parse(at))
  const days = Math.round((Date.parse(wibDay(now)) - Date.parse(day)) / DAY_MS)
  if (days <= 0) return 'Hari ini'
  if (days === 1) return 'Kemarin'
  return days <= 30 ? `${days} hari lalu` : formatFullDay(day)
}

/** `2026-08-12` becomes `12 Agu 2026`. */
export const formatFullDay = (date: string) => `${formatDay(date)} ${date.slice(0, 4)}`

/** How long something has been going on, in the largest unit that says enough. */
export function formatDuration(ms: number): { value: number; unit: 'menit' | 'jam' | 'hari' } {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  if (minutes < 60) return { value: minutes, unit: 'menit' }
  if (minutes < 48 * 60) return { value: Math.floor(minutes / 60), unit: 'jam' }
  return { value: Math.floor(minutes / (24 * 60)), unit: 'hari' }
}

/** After too many attempts: when the next one is let through, if the server said so. */
export function tooOften(seconds: number | undefined): string {
  if (!seconds) return 'Kebanyakan nyoba. Tunggu sebentar, lalu coba lagi.'
  const wait = seconds < 60 ? `${Math.ceil(seconds)} detik` : `${Math.ceil(seconds / 60)} menit`
  return `Kebanyakan nyoba. Coba lagi ${wait} lagi.`
}
