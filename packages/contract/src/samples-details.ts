/** Invented details per app, as drawn in `design/dasbor/rincian-*`. Nothing here is real. */
import type { AppSlug } from './common'
import type { AppDetails, RepoDetails } from './details'
import type { OpsEventsPage, OpsMetric, OpsOrganizationDetail, OpsSection } from './ops'

const at = '2026-12-29T13:43:00Z'
const dates = Array.from({ length: 30 }, (_, i) =>
  new Date(Date.UTC(2026, 10, 30 + i)).toISOString().slice(0, 10),
)
const days = (values: (number | null)[]) =>
  dates.map((date, i) => ({ date, value: values[i] ?? null }))
const metric = (
  key: string,
  label: string,
  value: number | null,
  series?: (number | null)[],
  unit: OpsMetric['unit'] = 'count',
): OpsMetric => ({ key, label, value, unit, ...(series && { series: days(series) }) })

const clockIn = [
  22, 24, 25, 23, 20, 9, 0, 24, 26, 27, 25, 22, 11, 0, 27, 26, 28, 27, 24, 12, 0, 28, 29, 27, 20, 0,
  10, 0, 29, 31,
]
const rare = Array.from({ length: 30 }, (_, i) => (i % 9 === 4 ? 1 : 0))

const attendance = (clock: number[], stopped?: OpsMetric): OpsSection => ({
  key: 'attendance',
  title: 'Absensi',
  metrics: [
    metric('clock_in', 'Absen masuk hari ini', clock.at(-1) ?? 0, clock),
    metric(
      'clock_out',
      'Absen pulang hari ini',
      Math.round((clock.at(-1) ?? 0) / 3),
      clock.map((n) => Math.max(0, n - 2)),
    ),
    metric('sent_late', 'Absen terkirim belakangan, 30 hari', 1, rare),
    metric('corrections', 'Koreksi absen, 30 hari', 4, rare),
    ...(stopped ? [stopped] : []),
  ],
})

const catatkerja: OpsSection[] = [
  attendance(clockIn, metric('stopped_7d', 'Usaha berhenti absen 7 hari', 2)),
  {
    key: 'features',
    title: 'Fitur yang dipakai, 30 hari',
    metrics: [
      metric('kasbon', 'Usaha memakai kasbon', 14),
      metric('jobs', 'Usaha memakai pekerjaan', 11),
      metric('payroll', 'Usaha memakai gajian', 9),
      metric('transactions', 'Usaha memakai transaksi', 5),
      metric('mcp', 'Usaha memakai asisten AI (MCP)', 2),
    ],
  },
  {
    key: 'health',
    title: 'Kesehatan usaha',
    metrics: [
      metric('setup_incomplete', 'Usaha yang setup-nya belum selesai', 9),
      metric('new_without_attendance', 'Usaha baru (30 hari) yang belum pernah absen', 6),
      metric('quiet_14d', 'Usaha tanpa aktivitas 14 hari', 4),
    ],
  },
]

const grown = Array.from({ length: 30 }, (_, i) => Math.floor((i * 8) / 28))
const catatsaldo: OpsSection[] = [
  {
    key: 'family',
    title: 'Keluarga',
    metrics: [
      metric('groups', 'Grup keluarga aktif', 8, grown),
      metric('membersAverage', 'Rata-rata anggota per grup', 3.1),
      metric('invitesCreated', 'Undangan dibuat, 30 hari', 14, rare),
      metric('invitesAccepted', 'Orang bergabung lewat undangan, 30 hari', 9, rare),
      metric('invitesExpired', 'Undangan kedaluwarsa, 30 hari', 3, rare),
    ],
  },
  {
    key: 'features',
    title: 'Fitur',
    metrics: [
      metric('sharedWalletPeople', 'Orang di keluarga yang berbagi dompet', 17),
      metric('sharedGoalPeople', 'Orang di target tabungan bersama', 6),
    ],
  },
  {
    key: 'retention',
    title: 'Kembali lagi',
    metrics: [
      metric('day1', 'Akun baru yang aktif lagi setelah 1 hari', 62, undefined, 'percent'),
      metric('day7', 'Akun baru yang aktif lagi setelah 7 hari', 38, undefined, 'percent'),
      metric('day30', 'Akun baru yang aktif lagi setelah 30 hari', null, undefined, 'percent'),
    ],
  },
  {
    key: 'devices',
    title: 'Perangkat',
    metrics: [
      metric('signedIn', 'Perangkat yang sedang masuk', 42),
      metric('perAccount', 'Rata-rata perangkat per akun yang sedang masuk', 1.2),
      metric('appVersion_1_1_0', 'Versi 1.1.0 di cadangan terakhir', 31),
      metric('appVersion_1_0_4', 'Versi 1.0.4 di cadangan terakhir', 11),
    ],
  },
]

const pairdraw: RepoDetails = {
  url: 'https://github.com/contoh/pairdraw',
  readAt: at,
  downloadsThisWeek: 63,
  downloadsDelta: 12,
  downloadsPerDay: days([null, null, null, ...clockIn.slice(3).map((n) => Math.round(n / 3))]),
  downloadsTotal: 2041,
  stars: 5,
  versions: [
    { version: '0.22.5', downloads: 412 },
    { version: '0.22.4', downloads: 268 },
    { version: '0.22.0', downloads: 341 },
    { version: '0.21.3', downloads: 187 },
  ],
  files: [
    { name: 'Mac, Apple Silicon', count: 297 },
    { name: 'Windows', count: 84 },
    { name: 'Linux', count: 31 },
  ],
  views: 182,
  clones: 41,
  referrers: [
    { name: 'github.com', count: 118 },
    { name: 'Google', count: 41 },
    { name: 'badrylabs.com', count: 23 },
  ],
  issues: { open: 7, unanswered: 2, pulls: 1 },
}
const unreleased: RepoDetails = {
  ...pairdraw,
  url: 'https://github.com/contoh/awet',
  downloadsThisWeek: null,
  downloadsDelta: null,
  downloadsPerDay: [],
  downloadsTotal: 0,
  stars: 0,
  versions: [],
  files: [],
  views: null,
  clones: null,
  referrers: [],
  issues: { open: 0, unanswered: 0, pulls: 0 },
}

const details = (slug: AppSlug, patch: Partial<AppDetails>): AppDetails => ({
  slug,
  generatedAt: at,
  sections: null,
  silent: false,
  repo: null,
  site: { opened: 240, pressed: 96, pressedRepo: 38 },
  ...patch,
})

export const detailSamples: Record<AppSlug, AppDetails> = {
  catatkerja: details('catatkerja', { sections: catatkerja }),
  catatsaldo: details('catatsaldo', { sections: catatsaldo }),
  pairdraw: details('pairdraw', { repo: pairdraw }),
  awet: details('awet', { repo: unreleased, site: { opened: 0, pressed: 0, pressedRepo: 0 } }),
  catatberkas: details('catatberkas', { site: { opened: 0, pressed: 0, pressedRepo: 0 } }),
}
/** An app that is connected but gave no answer. */
export const silentDetails = details('catatkerja', { silent: true })
export const longDetails = details('pairdraw', {
  repo: {
    ...pairdraw,
    downloadsThisWeek: 1_284_000,
    files: [
      { name: 'Pairdraw_0.22.5_universal-with-a-very-long-name-for-one-file.dmg', count: 987_654 },
    ],
    referrers: [{ name: 'forum.sangat-panjang-sekali.contoh.co.id', count: 88_000 }],
  },
})

const own = clockIn.map((n) => Math.round(n / 5))
export const organizationDetail = {
  sections: [
    attendance(
      own,
      metric('days_since_attendance', 'Hari sejak absen terakhir', 0, undefined, 'days'),
    ),
    {
      key: 'features',
      title: 'Fitur yang dipakai, 30 hari',
      metrics: [
        metric('kasbon', 'Kasbon', 4),
        metric('jobs', 'Pekerjaan', 25),
        metric('payroll', 'Bulan gaji yang dikunci atau dibayar', 1),
        metric('transactions', 'Transaksi toko', 0),
        metric('mcp', 'Panggilan asisten AI (MCP)', 0),
      ],
    },
  ],
  setup: [
    { key: 'branch_location', label: 'Lokasi cabang diisi', done: true },
    { key: 'employees', label: 'Karyawan ditambahkan', done: true },
    { key: 'employee_logins', label: 'Karyawan punya akun masuk', done: false },
  ],
  limits: { employees: 10, branches: 5 },
  storageBytes: 12_582_912,
  notes: [],
} satisfies Partial<OpsOrganizationDetail>

const happened: [string, string, string][] = [
  ['2026-12-29T05:20:00Z', 'Rina Lestari', 'Mengoreksi absen'],
  ['2026-12-29T02:05:00Z', 'Rina Lestari', 'Menyetujui kasbon'],
  ['2026-12-29T00:41:00Z', 'Dimas Pratama', 'Menolak pekerjaan'],
  ['2026-12-28T07:32:00Z', 'Rina Lestari', 'Mencairkan kasbon'],
  ['2026-12-28T04:10:00Z', 'Dimas Pratama', 'Mengubah ongkos pekerjaan'],
  ['2026-12-27T23:02:00Z', 'Rina Lestari', 'Menandai telat sudah dicek'],
  ['2026-12-27T01:15:00Z', 'Rina Lestari', 'Menambah karyawan'],
  ['2026-12-27T01:02:00Z', 'Rina Lestari', 'Mengubah lokasi cabang'],
]
export const organizationEvents: OpsEventsPage = {
  items: happened.map(([when, actorName, label], i) => ({
    id: `kejadian_${i + 1}`,
    at: when,
    actorName,
    label,
  })),
  page: 1,
  pageSize: 20,
  total: 124,
}
