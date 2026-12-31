/** Invented data for UI work and tests. No person, business or number here is real. */
import type { OpsActionResult } from './actions'
import type { ApiError, AppSlug, ErrorCode, Ok } from './common'
import type { OperationId } from './endpoints'
import type {
  OpsAccount,
  OpsAccountsPage,
  OpsAudience,
  OpsDetails,
  OpsEventsPage,
  OpsHealth,
  OpsOrganization,
  OpsOrganizationDetail,
  OpsOrganizationsPage,
  OpsTotals,
} from './ops'
import type { Overview, OverviewApp, OverviewDetail } from './overview'
import type {
  Alert,
  Alerts,
  HistoryItem,
  HistoryPage,
  Settings,
  SignedInDevice,
  SignedInDevices,
} from './owner'
import {
  detailSamples,
  longDetails,
  organizationDetail,
  organizationEvents,
  silentDetails,
} from './samples-details'
import type { DayValue, Site, SiteApp, SiteSnapshot } from './site'
import type { PublicStoryReceipt, StoriesPage, Story } from './stories'

const longPerson = 'Siti Nurhaliza Rahmawati Putri Kusumaningtyas Wulandari'
const longBusiness = 'CV Karya Bersama Nusantara Timur Sejahtera Abadi Makmur Jaya Sentosa'

/** `length` days ending on 2026-12-29, with a weekly dip. */
const series = (length: number, base: number): DayValue[] =>
  Array.from({ length }, (_, i) => ({
    date: new Date(Date.UTC(2026, 11, 29 - (length - 1 - i))).toISOString().slice(0, 10),
    value: Math.max(0, base + ((i * 7) % 11) - (i % 7 === 6 ? 9 : 0)),
  }))

const fail = (code: ErrorCode, message: string, field?: string): ApiError => ({
  error: { code, message, ...(field && { field }) },
})

const errors = {
  signedOut: fail('unauthorized', 'Sesi kamu habis. Masuk lagi.'),
  server: fail('internal', 'Ada yang rusak di server. Coba lagi.'),
  app: fail('app_unavailable', 'CatatKerja belum bisa dihubungi.'),
  secret: fail('unauthorized', 'Tidak diizinkan.'),
}

const row = (slug: AppSlug, name: string, patch: Partial<OverviewApp> = {}): OverviewApp => ({
  slug,
  name,
  status: 'unreleased',
  version: null,
  activeThisWeek: null,
  bars: [],
  crashRate: null,
  responseMs: null,
  rating: null,
  stars: null,
  downloads: null,
  checkedAt: null,
  alertedAt: null,
  ...patch,
})

const checkedAt = '2026-12-29T12:40:00Z'
const apps: OverviewApp[] = [
  row('catatkerja', 'CatatKerja', {
    status: 'up',
    version: '0.3.0',
    activeThisWeek: 41,
    bars: series(30, 26).map((d) => d.value),
    crashRate: 0.004,
    crashDate: '2026-12-27',
    responseMs: 212,
    rating: 4.6,
    ratingDate: '2026-12-24',
    checkedAt,
  }),
  row('catatsaldo', 'CatatSaldo', {
    status: 'up',
    version: '0.1.0',
    activeThisWeek: 1,
    bars: Array.from({ length: 30 }, (_, i) => (i < 19 ? null : i % 3 === 0 ? 0 : 1)),
    responseMs: 148,
    checkedAt,
  }),
  row('pairdraw', 'Pairdraw', {
    status: 'up',
    version: '0.22.5',
    stars: 5,
    downloads: 64,
    checkedAt,
  }),
  row('awet', 'Awet'),
  row('catatberkas', 'CatatBerkas'),
]

const overview: Overview = {
  generatedAt: checkedAt,
  days: 30,
  app: null,
  headline: { activeThisWeek: 42, deltaFromLastWeek: 5, accountsTotal: 60 },
  line: series(30, 30),
  events: [
    {
      id: 'evt_down',
      app: 'catatkerja',
      kind: 'down',
      at: '2026-12-08T20:12:00Z',
      date: '2026-12-09',
      label: 'Server mati',
    },
    {
      id: 'evt_release',
      app: 'catatkerja',
      kind: 'release',
      at: '2026-12-16T03:00:00Z',
      date: '2026-12-16',
      label: 'Rilis 0.3.0',
    },
    {
      id: 'evt_build',
      app: 'catatkerja',
      kind: 'build_failed',
      at: '2026-12-29T12:05:00Z',
      date: '2026-12-29',
      label: 'Build gagal',
    },
  ],
  apps,
  detail: null,
  openAlerts: 3,
  sourcesOff: [],
}

const detail: OverviewDetail = {
  accountsTotal: 59,
  newAccounts: 6,
  organizationsTotal: 35,
  serverErrorRate: 0.0002,
  inPlay: true,
  installs: 142,
  installsDate: '2026-12-24',
  anrRate: 0.001,
  anrDate: '2026-12-27',
  builds: [
    { name: 'Uji aplikasi', ok: false, at: '2026-12-29T12:05:00Z', url: null },
    { name: 'Deploy server', ok: true, at: '2026-12-28T09:00:00Z', url: null },
  ],
  topCrashes: [
    {
      title: 'Kamera gagal dibuka saat absen',
      androidVersion: '9',
      appVersion: '0.3.0',
      people: 5,
    },
  ],
  quotas: [
    { key: 'requests', used: 400_000, limit: 10_000_000 },
    { key: 'photos', used: 8_400_000_000, limit: 10_000_000_000 },
    { key: 'database', used: 12_000_000, limit: 5_000_000_000 },
  ],
  reviews: {
    average: 4.6,
    count: 23,
    items: [
      { stars: 5, text: 'Bagus, absen jadi nggak ribet.', date: '2026-12-28', version: '0.3.0' },
    ],
  },
}

const story: Story = {
  id: 'sty_1',
  text: 'Toko bangunan, 3 cabang. Butuh stok yang nyambung antar cabang.',
  name: 'Rina Lestari',
  contact: 'rina@contoh.id',
  state: 'new',
  createdAt: '2026-12-29T07:20:00Z',
}

const stories: StoriesPage = {
  items: [
    story,
    {
      id: 'sty_2',
      text: 'Klinik gigi, mau booking online sama pengingat WA.',
      name: 'Andi Wijaya',
      contact: '0812 0000 0000',
      state: 'read',
      createdAt: '2026-12-28T04:00:00Z',
    },
  ],
  page: 1,
  pageSize: 20,
  total: 2,
  newCount: 1,
}

const siteApp = (
  slug: AppSlug,
  order: number,
  status: SiteApp['status'],
  title: string,
): SiteApp => ({
  slug,
  order,
  status,
  title: { id: title, en: title },
  button: { id: 'Segera', en: 'Coming soon' },
  link: null,
})

const siteApps = [
  siteApp('catatkerja', 0, 'shown', 'CatatKerja'),
  siteApp('catatsaldo', 1, 'soon', 'Satu bola, satu transaksi'),
  siteApp('catatberkas', 2, 'building', 'CatatBerkas'),
  siteApp('pairdraw', 3, 'shown', 'Pairdraw'),
  siteApp('awet', 4, 'soon', 'Awet'),
]

const snapshot: SiteSnapshot = {
  version: 4,
  publishedAt: '2026-12-27T10:00:00Z',
  apps: siteApps,
  contacts: { instagram: 'badry.labs', whatsapp: '6281200000000' },
  changes: series(30, 8),
}

const site: Site = {
  draft: { apps: siteApps },
  published: snapshot,
  previousVersion: 3,
  hasChanges: false,
  openAlerts: 3,
  visits: {
    thisWeek: 318,
    deltaFromLastWeek: 41,
    line: series(30, 40),
    markers: [{ date: '2026-12-20', source: 'instagram' }],
    clicks: [
      { app: 'catatkerja', count: 96 },
      { app: 'pairdraw', count: 74 },
    ],
  },
}

const alert: Alert = {
  id: 'alr_1',
  key: 'quota:catatkerja:photos',
  kind: 'quota',
  level: 'danger',
  app: 'catatkerja',
  title: 'Tempat foto terisi 84%',
  detail: '8,4 dari 10 GB',
  openedAt: '2026-12-29T01:00:00Z',
  closedAt: null,
}

const alerts: Alerts = {
  open: [alert],
  closed: [
    {
      ...alert,
      id: 'alr_0',
      key: 'down:catatkerja',
      kind: 'server_down',
      level: 'info',
      title: 'Server hidup lagi',
      detail: 'Mati 6 menit',
      openedAt: '2026-12-08T20:12:00Z',
      closedAt: '2026-12-08T20:18:00Z',
    },
  ],
}

const settings: Settings = {
  notifications: {
    serverDown: true,
    errorsUp: true,
    quota: true,
    lowReview: false,
    newStory: true,
    quietHours: { from: '22:00', to: '06:00' },
  },
  contacts: snapshot.contacts,
  telegramConnected: true,
  apps: [
    { slug: 'catatkerja', status: 'up', checkedAt: '2026-12-29T02:55:00Z' },
    { slug: 'catatsaldo', status: 'up', checkedAt: '2026-12-29T02:55:00Z' },
    { slug: 'pairdraw', status: 'up', checkedAt: '2026-12-29T02:00:00Z' },
    { slug: 'awet', status: 'unreleased', checkedAt: null },
    { slug: 'catatberkas', status: 'unreleased', checkedAt: null },
  ],
  security: { totpEnabled: true, recoveryCodesLeft: 8, devices: 2 },
  openAlerts: 3,
}

const signedIn: SignedInDevice = {
  id: 'ses_1',
  current: true,
  userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15',
  signedInAt: '2026-12-20T02:00:00Z',
  lastSeenAt: '2026-12-29T01:12:00Z',
  expiresAt: '2027-01-28T01:12:00Z',
}
const signedInDevices: SignedInDevices = {
  items: [signedIn, { ...signedIn, id: 'ses_2', current: false, userAgent: 'badrylabs-hq/1.0' }],
}

// Made-up codes that open nothing.
const recoveryCodes = { recoveryCodes: ['aaaaa-11111', 'bbbbb-22222'] }

const change: HistoryItem = {
  id: 'aud_1',
  source: 'audit',
  at: '2026-12-29T02:00:00Z',
  actor: 'owner',
  action: 'settings.save',
  app: null,
  target: null,
  result: 'ok',
  label: null,
}

const history: HistoryPage = {
  items: [
    change,
    {
      id: 'evt_down',
      source: 'event',
      at: '2026-12-08T20:12:00Z',
      actor: 'system',
      action: 'down',
      app: 'catatkerja',
      target: null,
      result: null,
      label: 'Server mati',
    },
  ],
  page: 1,
  pageSize: 20,
  total: 2,
  thisMonth: 2,
  openAlerts: 3,
}

const account: OpsAccount = {
  id: 'usr_1',
  name: 'Rina Lestari',
  email: 'rina@contoh.id',
  role: 'owner',
  organizationId: 'org_1',
  organizationName: 'Toko Sinar Pagi',
  status: 'active',
  createdAt: '2026-08-12T02:00:00Z',
  lastSignInAt: '2026-12-29T01:12:00Z',
  devices: 2,
}

const accounts: OpsAccountsPage = {
  items: [
    account,
    {
      ...account,
      id: 'usr_2',
      name: 'Bayu Saputra',
      email: null,
      role: 'employee',
      lastSignInAt: null,
      devices: 0,
    },
  ],
  page: 1,
  pageSize: 20,
  total: 59,
  counts: { all: 59, active: 41, never: 7, disabled: 2 },
}

const organization: OpsOrganization = {
  id: 'org_1',
  name: 'Toko Sinar Pagi',
  ownerName: 'Rina Lestari',
  employees: 6,
  branches: 2,
  status: 'active',
  createdAt: '2026-08-12T02:00:00Z',
  lastActiveAt: '2026-12-29T01:12:00Z',
  activity: series(30, 6).map((d) => d.value),
}

const organizations: OpsOrganizationsPage = {
  items: [
    organization,
    {
      ...organization,
      id: 'org_2',
      name: 'Laundry Kilat',
      employees: 3,
      branches: 1,
      status: 'frozen',
      lastActiveAt: null,
      activity: [],
    },
  ],
  page: 1,
  pageSize: 20,
  total: 35,
  counts: { all: 35, active: 18, quiet: 4, frozen: 1 },
}

const noAccounts: OpsAccountsPage = {
  items: [],
  page: 1,
  pageSize: 20,
  total: 0,
  counts: { all: 0, active: 0, never: 0, disabled: 0 },
}
const noOrganizations: OpsOrganizationsPage = {
  items: [],
  page: 1,
  pageSize: 20,
  total: 0,
  counts: { all: 0, active: 0, quiet: 0, frozen: 0 },
}
const longAccounts: OpsAccountsPage = {
  ...accounts,
  items: [
    {
      ...account,
      name: longPerson,
      email: 'siti.nurhaliza.rahmawati.putri.kusumaningtyas@perusahaan-contoh.co.id',
      organizationName: longBusiness,
    },
  ],
  total: 12_480,
  counts: { all: 12_480, active: 9_999, never: 1_204, disabled: 310 },
}
const longOrganizations: OpsOrganizationsPage = {
  ...organizations,
  items: [{ ...organization, name: longBusiness, ownerName: longPerson, employees: 1_250 }],
  total: 4_200,
  counts: { all: 4_200, active: 3_100, quiet: 900, frozen: 12 },
}

const listAccounts = {
  normal: accounts,
  empty: noAccounts,
  long: longAccounts,
  error: errors.app,
}
const listOrganizations = {
  normal: organizations,
  empty: noOrganizations,
  long: longOrganizations,
  error: errors.app,
}
const oneOrganization = { ...organization, ...organizationDetail } satisfies OpsOrganizationDetail
const getOrganization = {
  normal: oneOrganization,
  empty: {
    ...oneOrganization,
    lastActiveAt: null,
    activity: [],
    sections: [],
    storageBytes: null,
  } satisfies OpsOrganizationDetail,
  long: {
    ...oneOrganization,
    name: longBusiness,
    ownerName: longPerson,
    notes: [{ id: 'catatan_1', text: longBusiness.repeat(3), createdAt: checkedAt }],
  } satisfies OpsOrganizationDetail,
}
const listOrganizationEvents = {
  normal: organizationEvents,
  empty: { items: [], page: 1, pageSize: 20, total: 0 } satisfies OpsEventsPage,
}
const opsDetails = {
  generatedAt: checkedAt,
  sections: detailSamples.catatkerja.sections ?? [],
} satisfies OpsDetails
const noBusiness = fail('not_found', 'Usaha ini tidak ada.')
const audience = { recipients: 59 } satisfies OpsAudience
const nobody = { recipients: 0 } satisfies OpsAudience
const done: OpsActionResult = { ok: true, recipients: null }
const ok: Ok = { ok: true }
const published = {
  normal: snapshot,
  error: fail('conflict', 'Belum ada versi sebelumnya.'),
}

const health: OpsHealth = { status: 'ok', version: '0.3.0', time: checkedAt }
const totals: OpsTotals = {
  date: '2026-12-29',
  accounts: {
    total: 59,
    newToday: 1,
    new7d: 6,
    activeToday: 30,
    active7d: 41,
    neverSignedIn: 7,
    disabled: 2,
  },
  organizations: { total: 35, active7d: 18, quiet14d: 4, frozen: 1 },
}
const receipt: PublicStoryReceipt = { id: 'sty_1' }

export const samples = {
  createStory: {
    normal: receipt,
    error: fail('invalid_request', 'Isi nomor WhatsApp atau email yang benar.', 'contact'),
  },
  recordVisit: { error: fail('rate_limited', 'Terlalu sering. Coba lagi sebentar.') },
  reportAndroidCrash: { error: fail('rate_limited', 'Terlalu sering. Coba lagi sejam lagi.') },
  getOverview: {
    normal: overview,
    /** `satu-app` of CatatKerja. */
    app: {
      ...overview,
      app: 'catatkerja',
      headline: { activeThisWeek: 41, deltaFromLastWeek: 4, accountsTotal: 59 },
      detail,
    } satisfies Overview,
    /** The first day: nothing has been measured yet. */
    empty: {
      ...overview,
      headline: { activeThisWeek: null, deltaFromLastWeek: null, accountsTotal: null },
      line: [],
      events: [],
      apps: apps.map((app) => row(app.slug, app.name, { status: 'unknown' })),
      openAlerts: 0,
    } satisfies Overview,
    long: {
      ...overview,
      headline: { activeThisWeek: 128_450, deltaFromLastWeek: -12_300, accountsTotal: 1_204_000 },
      line: series(30, 128_000),
      apps: apps.map((app) => ({ ...app, name: `${app.name} untuk ${longBusiness}` })),
      openAlerts: 120,
    } satisfies Overview,
    error: errors.server,
  },
  listStories: {
    normal: stories,
    empty: { items: [], page: 1, pageSize: 20, total: 0, newCount: 0 } satisfies StoriesPage,
    long: {
      ...stories,
      items: [{ ...story, name: longPerson, text: 'Aplikasi stok yang nyambung. '.repeat(60) }],
    } satisfies StoriesPage,
    error: errors.signedOut,
  },
  getStory: { normal: story, error: fail('not_found', 'Cerita ini sudah dihapus.') },
  updateStory: {
    normal: { ...story, state: 'answered' } satisfies Story,
    error: fail('not_found', 'Cerita ini sudah dihapus.'),
  },
  deleteStory: { normal: ok, error: fail('not_found', 'Cerita ini sudah dihapus.') },
  getSite: {
    normal: site,
    empty: {
      draft: { apps: [] },
      published: null,
      previousVersion: null,
      hasChanges: false,
      openAlerts: 0,
      visits: { thisWeek: 0, deltaFromLastWeek: 0, line: [], markers: [], clicks: [] },
    } satisfies Site,
    long: {
      ...site,
      hasChanges: true,
      draft: {
        apps: siteApps.map((app) => ({
          ...app,
          title: { id: longBusiness, en: longBusiness },
          link: 'https://example.com/a/very/long/address/that/has/to/be/cut/somewhere?ref=badrylabs',
        })),
      },
    } satisfies Site,
    error: errors.server,
  },
  saveSite: {
    normal: { ...site, hasChanges: true } satisfies Site,
    error: fail('invalid_request', 'Tautannya harus diawali https://', 'apps.0.link'),
  },
  publishSite: { normal: snapshot, error: errors.server },
  revertSite: published,
  getAlerts: {
    normal: alerts,
    empty: { open: [], closed: [] } satisfies Alerts,
    long: {
      open: [{ ...alert, title: `Tempat foto ${longBusiness} hampir penuh` }],
      closed: [],
    } satisfies Alerts,
    error: errors.server,
  },
  getHistory: {
    normal: history,
    empty: {
      items: [],
      page: 1,
      pageSize: 20,
      total: 0,
      thisMonth: 0,
      openAlerts: 0,
    } satisfies HistoryPage,
    long: {
      ...history,
      items: [{ ...change, action: 'organization.freeze', target: longBusiness }],
      total: 12_480,
      thisMonth: 1_204,
    } satisfies HistoryPage,
    /** `?action=announcement.send`: what `pengumuman` lists under the form. */
    announcements: {
      ...history,
      items: [
        {
          ...change,
          action: 'announcement.send',
          app: 'catatkerja',
          announcement: { title: 'Versi 0.3.0 sudah bisa diunduh', recipients: 57 },
        },
      ],
      total: 1,
      thisMonth: 1,
    } satisfies HistoryPage,
    error: errors.signedOut,
  },
  getSettings: { normal: settings, error: errors.signedOut },
  saveSettings: {
    normal: settings,
    error: fail('invalid_request', 'Nomor WhatsApp pakai kode negara.', 'contacts.whatsapp'),
  },
  addDevice: { normal: ok, error: errors.signedOut },
  removeDevice: { normal: ok, error: errors.signedOut },
  listSessions: {
    normal: signedInDevices,
    empty: { items: [] } satisfies SignedInDevices,
    long: {
      items: [{ ...signedIn, userAgent: longBusiness.repeat(4) }],
    } satisfies SignedInDevices,
    error: errors.signedOut,
  },
  signOutSession: { normal: ok, error: fail('not_found', 'Perangkat ini sudah keluar.') },
  signOutAll: { normal: ok, error: errors.signedOut },
  getSecurity: {
    normal: { totpEnabled: true, recoveryCodesLeft: 8 },
    empty: { totpEnabled: true, recoveryCodesLeft: 0 },
    error: errors.signedOut,
  },
  changePassword: {
    normal: ok,
    error: fail('forbidden', 'Kata sandinya salah.', 'currentPassword'),
  },
  startAuthenticator: {
    normal: {
      totpUri:
        'otpauth://totp/badry.labs:owner%40contoh.id?secret=CONTOHKUNCIBUKANASLI&issuer=badry.labs&digits=6&period=30',
    },
    error: fail('forbidden', 'Kata sandinya salah.', 'password'),
  },
  confirmAuthenticator: {
    normal: recoveryCodes,
    error: fail('conflict', 'Penyiapan sudah kedaluwarsa. Mulai lagi.'),
  },
  createRecoveryCodes: {
    normal: recoveryCodes,
    error: fail('totp_required', 'Kodenya salah atau sudah lewat.', 'totp'),
  },
  listAccounts,
  listOrganizations,
  getAppDetails: {
    normal: detailSamples.catatkerja,
    empty: silentDetails,
    long: longDetails,
    error: errors.signedOut,
  },
  getOrganization: { ...getOrganization, error: noBusiness },
  listOrganizationEvents: { ...listOrganizationEvents, error: noBusiness },
  getAudience: { normal: audience, empty: nobody, error: errors.app },
  runAction: {
    normal: done,
    error: fail('totp_required', 'Kodenya salah atau sudah lewat.', 'totp'),
  },
  getHeartbeat: {
    normal: { lastRunAt: checkedAt, ageSeconds: 120 },
    error: errors.server,
  },
  getAndroidRelease: {
    normal: {
      newest: {
        versionCode: 2,
        versionName: '1.1.0',
        size: 6_400_000,
        sha256: '0f1e2d3c4b5a69788796a5b4c3d2e1f00f1e2d3c4b5a69788796a5b4c3d2e1f0',
        notes: {
          id: ['Rincian per aplikasi dan per usaha', 'Batas usaha bisa diubah dari HP'],
          en: ['Details of each app and business', 'Change the limits of a business'],
        },
        publishedAt: checkedAt,
      },
      minimum: 1,
    },
    empty: { newest: null, minimum: 1 },
    error: errors.server,
  },
  getAndroidPackage: { error: fail('not_found', 'Versi ini tidak ada.') },
  opsHealth: { normal: health, error: errors.secret },
  opsTotals: { normal: totals, error: errors.secret },
  opsAccounts: { ...listAccounts, error: errors.secret },
  opsOrganizations: { ...listOrganizations, error: errors.secret },
  opsDetails: { normal: opsDetails, error: errors.secret },
  opsOrganization: { ...getOrganization, error: noBusiness },
  opsOrganizationEvents: { ...listOrganizationEvents, error: noBusiness },
  opsAudience: { normal: audience, empty: nobody, error: errors.secret },
  opsAction: { normal: done, error: errors.secret },
} satisfies Record<OperationId, object>

export { detailSamples, longDetails, silentDetails } from './samples-details'
