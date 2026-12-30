/** Invented answers for Peringatan, Riwayat and Pengaturan. Never part of a normal build. */
import type {
  Alert,
  Alerts,
  ApiError,
  AppSlug,
  HistoryItem,
  HistoryPage,
  Settings,
  SignedInDevice,
  SignedInDevices,
} from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { wibDay } from '../lib/format'

const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
const LONG_NAME = 'CV Karya Bersama Nusantara Sejahtera Abadi Cabang Kepulauan Yapen Utara'

const before = (now: number, daysAgo: number, minutes = 0) =>
  new Date(now - daysAgo * DAY_MS - minutes * MINUTE_MS).toISOString()

/** A clock time in WIB, `daysAgo` days before today. */
const wibTime = (now: number, daysAgo: number, clock: string) =>
  new Date(`${wibDay(now - daysAgo * DAY_MS)}T${clock}:00+07:00`).toISOString()

export function sampleAlerts(name: string | undefined, now: number): Alerts {
  const alert = (
    kind: Alert['kind'],
    title: string,
    detail: string,
    minutes: number,
    rest: Partial<Alert> = {},
  ): Alert => ({
    id: `alr_${kind}_${minutes}`,
    key: `${kind}:catatkerja`,
    kind,
    level: 'danger',
    app: 'catatkerja',
    title,
    detail,
    openedAt: before(now, 0, minutes),
    closedAt: null,
    ...rest,
  })
  if (name === 'pertama') return { open: [], closed: [] }
  const closed = [
    alert('server_down', 'Server hidup lagi', 'Mati 6 menit', 6, {
      level: 'info',
      openedAt: wibTime(now, 20, '03:12'),
      closedAt: wibTime(now, 20, '03:18'),
    }),
  ]
  if (name === 'tenang') return { open: [], closed }
  const open = [
    alert('build_failed', 'Build gagal', '', 40),
    alert('quota', 'Tempat foto terisi 84%', '8,4 dari 10 GB', 90),
    alert('quiet_organizations', '4 usaha sepi 14 hari', '', 600, { level: 'info' }),
  ]
  if (name === 'mati') {
    open.unshift(
      alert('server_down', 'CatatKerja tidak menjawab', 'Dua pemeriksaan berturut-turut gagal.', 4),
    )
  }
  if (name !== 'panjang') return { open, closed }
  return {
    open: Array.from({ length: 120 }, (_, i) =>
      alert('quota', `Tempat foto ${LONG_NAME} hampir penuh`, `${LONG_NAME} 8,4 dari 10 GB`, i, {
        id: `alr_long_${i}`,
        app: i % 3 === 0 ? null : 'catatkerja',
      }),
    ),
    closed,
  }
}

function historyItems(now: number): HistoryItem[] {
  const row = (
    at: string,
    actor: HistoryItem['actor'],
    action: string,
    app: AppSlug | null,
    rest: Partial<HistoryItem> = {},
  ): HistoryItem => ({
    id: `${action} ${at}`,
    source: actor === 'owner' ? 'audit' : 'event',
    at,
    actor,
    action,
    app,
    target: null,
    result: actor === 'owner' ? 'ok' : null,
    label: null,
    ...rest,
  })
  const drawn = [
    row(before(now, 0, 25), 'owner', 'organization.freeze', 'catatkerja', {
      target: 'Laundry Kilat',
    }),
    row(before(now, 0, 343), 'owner', 'account.sendPasswordReset', 'catatkerja', {
      target: 'Yohanes Rumbiak',
    }),
    row(wibTime(now, 1, '21:47'), 'owner', 'account.signOut', 'catatsaldo'),
    row(wibTime(now, 1, '10:32'), 'owner', 'account.sendPasswordReset', 'catatkerja', {
      result: 'pending',
    }),
    row(wibTime(now, 1, '09:00'), 'owner', 'announcement.send', 'catatkerja', {
      label: 'Pengumuman terkirim ke 58 orang',
    }),
    row(wibTime(now, 20, '03:18'), 'system', 'up', 'catatkerja', {
      label: 'Server hidup lagi setelah 6 menit',
    }),
    row(wibTime(now, 20, '03:12'), 'system', 'down', 'catatkerja', { label: 'Server mati' }),
  ]
  const older = Array.from({ length: 40 }, (_, i) =>
    i % 2 === 0
      ? row(wibTime(now, 21 + i, '10:15'), 'system', 'release', 'catatkerja', {
          label: `Rilis 0.2.${40 - i}`,
        })
      : row(wibTime(now, 21 + i, '08:30'), 'owner', 'settings.save', null),
  )
  return [...drawn, ...older]
}

export function sampleHistory(
  query: URLSearchParams,
  name: string | undefined,
  now: number,
): HistoryPage {
  const page = Number(query.get('page') ?? 1)
  const pageSize = Number(query.get('pageSize') ?? 20)
  const app = query.get('app')
  const actor = query.get('actor')
  const all = historyItems(now)
    .map((item) => (name === 'panjang' && item.target ? { ...item, target: LONG_NAME } : item))
    .filter((item) => (!app || item.app === app) && (!actor || item.actor === actor))
  const items = name === 'pertama' ? [] : all
  const filtered = app !== null || actor !== null
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: items.length,
    thisMonth:
      name === 'panjang'
        ? 12_480
        : items.length === 0
          ? 0
          : filtered
            ? Math.min(items.length, 18)
            : 24,
    openAlerts: sampleAlerts(name, now).open.length,
  }
}

export function sampleSettings(name: string | undefined, now: number): Settings {
  const { notifications, contacts } = samples.saveSettings.normal
  const first = name === 'pertama'
  return {
    contacts,
    notifications: { ...notifications, ...(first && { quietHours: null }) },
    ...(name === 'panjang' && {
      contacts: { instagram: 'badry.labs.kepulauan.yapen.ind', whatsapp: '628524430405012' },
    }),
    telegramConnected: !first,
    apps: [
      {
        slug: 'catatkerja',
        status: name === 'mati' ? 'down' : first ? 'unknown' : 'up',
        checkedAt: first ? null : before(now, 0, 2),
      },
      { slug: 'catatsaldo', status: 'up', checkedAt: before(now, 0, 2) },
      { slug: 'pairdraw', status: 'up', checkedAt: before(now, 0, 60) },
      { slug: 'awet', status: 'unreleased', checkedAt: null },
      { slug: 'catatberkas', status: 'unreleased', checkedAt: null },
    ],
    security: { totpEnabled: true, recoveryCodesLeft: 8, devices: name === 'panjang' ? 12 : 2 },
    openAlerts: sampleAlerts(name, now).open.length,
  }
}

const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'

export function sampleDevices(name: string | undefined, now: number): SignedInDevices {
  const device = (id: string, userAgent: string | null, minutes: number): SignedInDevice => ({
    id,
    current: id === 'ses_1',
    userAgent,
    signedInAt: before(now, 9),
    lastSeenAt: before(now, 0, minutes),
    expiresAt: before(now, -30),
  })
  const two = [device('ses_1', MAC, 0), device('ses_2', 'badrylabs-hq/1.0', 180)]
  if (name !== 'panjang') return { items: two }
  const many = Array.from({ length: 10 }, (_, i) =>
    device(`ses_long_${i}`, i === 0 ? null : LONG_NAME.repeat(4), 4000 + i * 2000),
  )
  return { items: [...two, ...many] }
}

const refuse = (status: number, code: ApiError['error']['code'], message: string, field: string) =>
  Response.json({ error: { code, message, field } } satisfies ApiError, { status })

export const SAMPLE_CODES = [
  'k7f2p-9xmra',
  'w3nqd-t8vhc',
  'b6yzj-4rkse',
  'h9gcu-m2wfx',
  'q5tpn-7dzab',
  'v8kxe-3jhrm',
  'c4wsf-6ngyq',
  'r2mbv-8uctk',
]

/** `salah` as a password and 000000 as a code are refused, everything else is right. */
export async function sampleChange(path: string, body: object | undefined): Promise<Response> {
  await new Promise((resolve) => setTimeout(resolve, 250))
  const sent = (body ?? {}) as Record<string, unknown>
  if (sent.password === 'salah' || sent.currentPassword === 'salah') {
    const field = 'password' in sent ? 'password' : 'currentPassword'
    return refuse(403, 'forbidden', 'Kata sandinya salah.', field)
  }
  if (sent.recoveryCode === 'salah') {
    return refuse(403, 'forbidden', 'Kodenya salah atau sudah dipakai.', 'recoveryCode')
  }
  if (sent.totp === '000000') {
    return refuse(403, 'totp_required', 'Kodenya salah atau sudah lewat.', 'totp')
  }
  if (path.endsWith('/authenticator')) {
    // A made-up key that opens nothing.
    return Response.json({
      totpUri:
        'otpauth://totp/badry.labs:rina%40contoh.id?secret=CONTOHKUNCIBUKANASLI234567ABCDEF&issuer=badry.labs&digits=6&period=30',
    })
  }
  if (path.endsWith('/verify') || path.endsWith('/recovery-codes')) {
    return Response.json({ recoveryCodes: SAMPLE_CODES })
  }
  return Response.json({ ok: true })
}
