import type { AppSlug, OpsMetric, OpsSection, RepoDetails } from '@badrylabs/contract'
import {
  Briefcase,
  Check,
  Clock,
  CloudUpload,
  HandCoins,
  History,
  ListChecks,
  LogIn,
  LogOut,
  type LucideIcon,
  MapPin,
  Moon,
  Pencil,
  ReceiptText,
  Send,
  Store,
  Target,
  User,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Wallet,
} from 'lucide-react'
import { formatBytes, formatCount, formatDecimal, formatPercent, formatShort } from './format'

/** How the page draws a group of numbers. `rows` is also for a group it does not know. */
export type Shape = 'pick' | 'share' | 'percent' | 'versions' | 'rows'

interface SectionWords {
  title: string
  side?: string
  shape: Shape
}

/** The groups known today, per app because two apps use the same key. */
const SECTIONS: Partial<Record<AppSlug, Record<string, SectionWords>>> = {
  catatkerja: {
    attendance: { title: 'Absensi', side: '30 hari', shape: 'pick' },
    features: { title: 'Fitur yang dipakai', side: '30 hari', shape: 'share' },
  },
  catatsaldo: {
    family: { title: 'Keluarga', side: '30 hari', shape: 'pick' },
    retention: { title: 'Kembali lagi', side: 'akun baru', shape: 'percent' },
    features: { title: 'Dipakai bareng', shape: 'rows' },
    devices: { title: 'Perangkat', shape: 'versions' },
  },
}

export interface MetricWords {
  label: string
  /** Where a phone has no room for the label. */
  short?: string
  Icon?: LucideIcon
  /** After the number. */
  unit?: string
  /** The filter of the list behind the number, as in the address. */
  filter?: string
  /** Wrong as soon as it is not zero. */
  danger?: true
}

/** Every short name there is for a number, by the key of its group and its own. */
const METRICS: Record<string, MetricWords> = {
  'attendance.clock_in': { label: 'Masuk hari ini', Icon: LogIn },
  'attendance.clock_out': { label: 'Pulang hari ini', Icon: LogOut },
  'attendance.corrections': { label: 'Koreksi', Icon: Pencil },
  'attendance.sent_late': { label: 'Terkirim telat', Icon: CloudUpload },
  'attendance.stopped_7d': {
    ...{ label: 'Berhenti absen 7 hari', Icon: UserX },
    ...{ filter: 'berhenti', danger: true },
  },
  'health.setup_incomplete': { label: 'Setup belum selesai', Icon: ListChecks, filter: 'setup' },
  'health.new_without_attendance': {
    ...{ label: 'Baru, belum pernah absen', Icon: Store, filter: 'baru' },
  },
  'health.quiet_14d': { label: 'Sepi 14 hari', Icon: Moon, filter: 'sepi' },
  'features.kasbon': { label: 'Kasbon', unit: 'usaha' },
  'features.jobs': { label: 'Pekerjaan', unit: 'usaha' },
  'features.payroll': { label: 'Gajian', unit: 'usaha' },
  'features.transactions': { label: 'Transaksi', unit: 'usaha' },
  'features.mcp': { label: 'Asisten AI', unit: 'usaha' },
  'family.groups': { label: 'Grup', Icon: Users, unit: 'grup' },
  'family.membersAverage': { label: 'Anggota per grup', short: 'Per grup', Icon: User },
  'family.invitesCreated': { label: 'Undangan dibuat', short: 'Undangan', Icon: Send },
  'family.invitesAccepted': { label: 'Bergabung', Icon: UserCheck },
  'family.invitesExpired': { label: 'Kedaluwarsa', Icon: Clock },
  'features.sharedWalletPeople': { label: 'Berbagi dompet', Icon: Wallet, unit: 'orang' },
  'features.sharedGoalPeople': { label: 'Target tabungan bersama', Icon: Target, unit: 'orang' },
  'retention.day1': { label: 'Setelah 1 hari' },
  'retention.day7': { label: 'Setelah 7 hari' },
  'retention.day30': { label: 'Setelah 30 hari' },
  'devices.signedIn': { label: 'Sedang masuk' },
}

/** The order of the drawing, for the numbers an app may send in another one. */
const ORDER = Object.keys(METRICS)

const known = <T>(words: Record<string, T> | undefined, key: string): T | undefined =>
  words && Object.hasOwn(words, key) ? words[key] : undefined

/** A number that is new since this version keeps the words of the app. */
export function wordsOf(section: string, { key, label }: OpsMetric): MetricWords {
  const version = /^appVersion_(.+)$/.exec(key)?.[1]
  if (version) return { label: `Versi ${version.replaceAll('_', '.')}` }
  return known(METRICS, `${section}.${key}`) ?? { label }
}

export function formatMetric({ value, unit }: Pick<OpsMetric, 'value' | 'unit'>): string {
  if (value === null) return '–'
  if (unit === 'percent') return formatPercent(value / 100)
  if (unit === 'bytes') return formatBytes(value)
  const number = Number.isInteger(value) ? formatShort(value) : formatDecimal(value)
  return unit === 'days' ? `${number} hari` : number
}

export interface Group extends SectionWords {
  key: string
  metrics: OpsMetric[]
}

/**
 * The groups of an app in the order of the drawings, the new ones last. What needs a look comes
 * from two of them, so it is a group of its own.
 */
export function groupsOf(app: AppSlug, sections: OpsSection[]) {
  const looks: { section: string; metric: OpsMetric }[] = []
  const groups: Group[] = []
  for (const { key, title, metrics } of sections) {
    const rest: OpsMetric[] = []
    for (const metric of metrics) {
      const needsLook = key === 'health' || (key === 'attendance' && metric.key === 'stopped_7d')
      if (needsLook) looks.push({ section: key, metric })
      else rest.push(metric)
    }
    if (rest.length === 0) continue
    const words = known(SECTIONS[app], key) ?? { title, shape: 'rows' as const }
    groups.push({ key, ...words, metrics: inOrder(key, rest) })
  }
  const place = ({ key }: Group) => {
    const at = Object.keys(SECTIONS[app] ?? {}).indexOf(key)
    return at < 0 ? Number.POSITIVE_INFINITY : at
  }
  // The number that is wrong comes last, as in the drawing.
  looks.sort((a, b) => Number(a.section !== 'health') - Number(b.section !== 'health'))
  const sorted = groups
    .map((group, i) => ({ group, i, at: place(group) }))
    .sort((a, b) => (a.at === b.at ? a.i - b.i : a.at - b.at))
    .map(({ group }) => group)
  return { looks, groups: sorted }
}

function inOrder(section: string, metrics: OpsMetric[]): OpsMetric[] {
  const place = ({ key }: OpsMetric) => {
    const at = ORDER.indexOf(`${section}.${key}`)
    return at < 0 ? ORDER.length : at
  }
  return [...metrics].sort((a, b) => place(a) - place(b))
}

/** The six numbers of one business, as drawn. */
const BUSINESS: [section: string, key: string, label: string][] = [
  ['attendance', 'clock_in', 'Absen hari ini'],
  ['attendance', 'corrections', 'Koreksi'],
  ['features', 'kasbon', 'Kasbon'],
  ['features', 'jobs', 'Pekerjaan'],
  ['features', 'transactions', 'Transaksi'],
  ['features', 'mcp', 'Asisten AI'],
]
/** What the app sends about a business and the drawing leaves out. */
const LEFT_OUT = [
  'attendance.clock_out',
  'attendance.sent_late',
  'attendance.days_since_attendance',
  'features.payroll',
]

/** The numbers of one business: the known ones by their short names, then what is new. */
export function businessNumbers(
  sections: OpsSection[],
): { metric: OpsMetric; words: MetricWords }[] {
  const all = sections.flatMap(({ key, metrics }) =>
    metrics.map((metric) => ({ name: `${key}.${metric.key}`, metric })),
  )
  const drawn = BUSINESS.flatMap(([section, key, label]) => {
    const found = all.find(({ name }) => name === `${section}.${key}`)
    return found ? [{ metric: found.metric, words: { label } }] : []
  })
  const names = [...LEFT_OUT, ...BUSINESS.map(([section, key]) => `${section}.${key}`)]
  const fresh = all
    .filter(({ name }) => !names.includes(name))
    .map(({ metric }) => ({ metric, words: { label: metric.label } }))
  return [...drawn, ...fresh]
}

const FILES: [pattern: RegExp, name: string][] = [
  [/^latest\.json$/i, 'Pembaruan otomatis'],
  [/(aarch64|arm64)\.dmg$/i, 'Mac, Apple Silicon'],
  [/(x64|x86_64|intel)\.dmg$/i, 'Mac, Intel'],
]

/** What a released file is for. One that is not known keeps its own name. */
export const fileName = (name: string) => FILES.find(([pattern]) => pattern.test(name))?.[1] ?? name

/** GitHub counts nothing for an app that was never released. */
export const isReleased = ({ versions, downloadsTotal }: RepoDetails) =>
  versions.length > 0 || downloadsTotal > 0

/** By the words of the label, the first that fits: `Mengubah lokasi cabang` is about the place. */
const EVENTS: [pattern: RegExp, Icon: LucideIcon][] = [
  [/\bdicek\b/i, Check],
  [/\blokasi\b/i, MapPin],
  [/\bongkos\b/i, Pencil],
  [/\b(menambah|mengundang) karyawan\b/i, UserPlus],
  [/\bkasbon\b/i, HandCoins],
  [/\babsen\b/i, Clock],
  [/\bpekerjaan\b/i, Briefcase],
  [/\b(gaji|gajian|slip)\b/i, ReceiptText],
  [/\bcabang\b/i, MapPin],
  [/\bkaryawan\b/i, User],
]

export const eventIcon = (label: string): LucideIcon =>
  EVENTS.find(([pattern]) => pattern.test(label))?.[1] ?? History

/** `14 usaha`. */
export const withUnit = (value: string, unit?: string) =>
  unit && value !== '–' ? `${value} ${unit}` : value

export const ofBusinesses = (total: number | null) =>
  total === null ? undefined : `dari ${formatCount(total)} usaha`
