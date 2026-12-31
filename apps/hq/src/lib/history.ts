import type { HistoryActor, HistoryItem } from '@badrylabs/contract'
import { formatDay, formatFullDay, MONTH_NAMES } from './format'

/** The filter as the address says it. */
export const ACTORS = { kamu: 'owner', otomatis: 'system' } as const satisfies Record<
  string,
  HistoryActor
>
export type ActorName = keyof typeof ACTORS

export const readActor = (raw: unknown): ActorName | undefined =>
  raw === 'kamu' || raw === 'otomatis' ? raw : undefined

/** What was done, said about its target. The first word is used when the target is not known. */
const DONE: Record<string, [thing: string, done: string]> = {
  'organization.freeze': ['Usaha', 'dibekukan'],
  'organization.activate': ['Usaha', 'diaktifkan lagi'],
  'organization.delete': ['Usaha', 'dihapus'],
  'account.disable': ['Akun', 'dinonaktifkan'],
  'account.enable': ['Akun', 'diaktifkan lagi'],
  'account.delete': ['Akun', 'dihapus'],
}

/** What was done, without a target to name first. */
const PLAIN: Record<string, [text: string, failed: string]> = {
  'settings.save': ['Pengaturan disimpan', 'Pengaturan gagal disimpan'],
  'announcement.send': ['Pengumuman terkirim', 'Pengumuman gagal terkirim'],
  'story.delete': ['Cerita dihapus', 'Cerita gagal dihapus'],
  'security.password': ['Kata sandi diganti', 'Kata sandi gagal diganti'],
  'security.authenticator.start': [
    'Autentikator baru mulai disiapkan',
    'Autentikator baru gagal disiapkan',
  ],
  'security.authenticator': ['Autentikator diganti', 'Autentikator gagal diganti'],
  'security.recoveryCodes': ['Kode pemulihan baru dibuat', 'Kode pemulihan gagal dibuat'],
  'security.reset': ['Akun diatur ulang', 'Akun gagal diatur ulang'],
  new_story: ['Cerita baru masuk', 'Cerita baru masuk'],
  job_failed: ['Pekerjaan otomatis gagal', 'Pekerjaan otomatis gagal'],
  down: ['Server mati', 'Server mati'],
  up: ['Server hidup lagi', 'Server hidup lagi'],
  release: ['Rilis baru', 'Rilis baru'],
  build_failed: ['Build gagal', 'Build gagal'],
  review: ['Ulasan baru', 'Ulasan baru'],
}

/** An app that did not answer: what was tried, never said as done or failed. */
const TRIED: Record<string, string> = {
  'organization.freeze': 'Membekukan usaha',
  'organization.activate': 'Mengaktifkan usaha',
  'organization.delete': 'Menghapus usaha',
  'organization.setLimits': 'Mengubah batas usaha',
  'account.signOut': 'Mengeluarkan semua perangkat',
  'account.sendPasswordReset': 'Mengirim tautan ganti sandi',
  'account.disable': 'Menonaktifkan akun',
  'account.enable': 'Mengaktifkan akun',
  'account.delete': 'Menghapus akun',
  'announcement.send': 'Mengirim pengumuman',
}

const lookUp = <T>(words: Record<string, T>, action: string): T | undefined =>
  Object.hasOwn(words, action) ? words[action] : undefined

export function sentenceOf({ action, target, label, result }: HistoryItem): string {
  if (label) return label
  if (result === 'pending') return `${lookUp(TRIED, action) ?? action}: hasil belum diketahui`
  const failed = result === 'failed'
  const plain = lookUp(PLAIN, action)
  if (plain) return plain[failed ? 1 : 0]
  const not = failed ? 'gagal ' : ''
  if (action === 'account.sendPasswordReset') {
    return `Tautan ganti sandi ${not}dikirim${target ? ` ke ${target}` : ''}`
  }
  if (action === 'organization.setLimits') return `Batas ${target ?? 'usaha'} ${not}diubah`
  if (action === 'account.signOut') {
    return `Semua perangkat ${target ? `${target} ` : ''}${not}dikeluarkan`
  }
  const [thing, done] = lookUp(DONE, action) ?? []
  // An action this version does not know yet is still worth a line.
  return thing ? `${target ?? thing} ${not}${done}` : [action, target].filter(Boolean).join(' ')
}

export const isTrouble = ({ action, result }: HistoryItem) =>
  result === 'failed' || ['down', 'build_failed', 'job_failed'].includes(action)

const formatters = new Map<string, Intl.DateTimeFormat>()

/** The calendar day of a moment in a zone, as `2026-12-09`; without a zone, in the viewer's own. */
export function dayIn(at: number | string, timeZone?: string): string {
  const key = timeZone ?? ''
  let format = formatters.get(key)
  if (!format) {
    format = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      ...(timeZone && { timeZone }),
    })
    formatters.set(key, format)
  }
  return format.format(new Date(at))
}

/** `Hari ini`, `Kemarin`, `9 Desember`, and the year once it is another one. */
export function nameDay(day: string, today: string): string {
  if (day === today) return 'Hari ini'
  if (Date.parse(today) - Date.parse(day) === 86_400_000) return 'Kemarin'
  const [year, month, date] = day.split('-').map(Number) as [number, number, number]
  const name = `${date} ${MONTH_NAMES[month - 1]}`
  return today.startsWith(String(year)) ? name : `${name} ${year}`
}

/** The same where there is less room: `9 Des`. */
export function nameDayShort(day: string, today: string): string {
  const name = nameDay(day, today)
  if (!/^\d/.test(name)) return name
  return day.slice(0, 4) === today.slice(0, 4) ? formatDay(day) : formatFullDay(day)
}

/** Rows under their day, in the order they came. A row that moved to the next page shows once. */
export function groupByDay<T extends { id: string; at: string }>(items: T[], timeZone?: string) {
  const days = new Map<string, T[]>()
  const seen = new Set<string>()
  for (const item of items) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    const day = dayIn(item.at, timeZone)
    const rows = days.get(day)
    if (rows) rows.push(item)
    else days.set(day, [item])
  }
  return [...days].map(([day, rows]) => ({ day, rows }))
}
