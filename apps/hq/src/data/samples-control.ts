/** Invented people and businesses that can be searched and changed. Never part of a normal build. */
import type {
  ActionRequest,
  ApiError,
  AppDetails,
  AppSlug,
  HistoryItem,
  HistoryPage,
  OpsAccount,
  OpsAccountsPage,
  OpsEventsPage,
  OpsMetric,
  OpsOrganization,
  OpsOrganizationDetail,
  OpsOrganizationsPage,
  OpsSection,
} from '@badrylabs/contract'
import { detailSamples, longDetails, samples, silentDetails } from '@badrylabs/contract/samples'
import { rowAfter } from '../lib/control-rows'
import { wibDay } from '../lib/format'

const DAY_MS = 86_400_000
const LONG_BUSINESS = 'CV Karya Bersama Nusantara Sejahtera Abadi Cabang Kepulauan Yapen Utara'
const LONG_PERSON = 'Siti Nurhaliza Rahmawati Putri Kusumaningtyas Wulandari'

const { normal: accountsPage } = samples.listAccounts
const { normal: businessesPage } = samples.listOrganizations
const BARS = [27, 23, 17, 18, 5, 21, 5, 8, 10, 18, 5, 5, 17, 20]

type Known = [name: string, employees: number, branches: number, daysAgo: number | null]
const BUSINESSES: Known[] = [
  ['Toko Sinar Pagi', 6, 2, 0],
  ['Bengkel Maju Terus', 12, 3, 0],
  ['CV Karya Bersama Nusantara Timur', 24, 4, 1],
  ['Kedai Senja', 5, 1, 2],
  ['Warung Bu Ina', 2, 1, 18],
  ['Laundry Kilat', 3, 1, null],
]
type Person = [name: string, role: OpsAccount['role'], business: number, daysAgo: number | null]
const PEOPLE: Person[] = [
  ['Rina Lestari', 'owner', 0, 0],
  ['Andi Wijaya', 'employee', 0, 0],
  ['Yohanes Rumbiak', 'admin', 1, 1],
  ['Siti Nurhaliza Rahmawati Putri', 'employee', 2, 3],
  ['Dewi Anggraini', 'owner', 3, 2],
  ['Bayu Saputra', 'employee', 5, null],
]
const FIRST = ['Agus', 'Budi', 'Citra', 'Eka', 'Fajar', 'Gita', 'Hana', 'Indra', 'Joko', 'Kartika']
const LAST = ['Pratama', 'Wibowo', 'Kusuma', 'Santoso', 'Hidayat', 'Mansur', 'Rahayu']
const SHOPS = ['Toko', 'Warung', 'Bengkel', 'Kedai', 'Salon', 'Apotek', 'Laundry']

/** Which numbers of an app are a list of businesses, and by which filter. */
const NEEDS: Record<string, string> = {
  setup_incomplete: 'setup',
  new_without_attendance: 'unused',
  quiet_14d: 'quiet',
  stopped_7d: 'stopped',
}
const pick = <T>(list: readonly T[], i: number) => list[i % list.length] as T
const fail = (
  status: number,
  code: ApiError['error']['code'],
  message: string,
  field?: string,
) => ({
  status,
  json: { error: { code, message, field } } satisfies ApiError,
})

/** The apps behind hq for one kind of day. It keeps what was changed and what was sent. */
export class SampleControl {
  private businesses: OpsOrganization[]
  private people: OpsAccount[]
  private savers: OpsAccount[]
  private log: HistoryItem[]
  private readonly now: number
  private readonly day: string | undefined

  constructor(name: string | undefined, now: number) {
    this.now = now
    this.day = name
    const at = (daysAgo: number | null) =>
      daysAgo === null ? null : new Date(now - daysAgo * DAY_MS - 60_000).toISOString()
    const long = name === 'panjang'
    const none = name === 'pertama'

    this.businesses = Array.from({ length: none ? 0 : long ? 1200 : 35 }, (_, i) => {
      const known = long ? undefined : BUSINESSES[i]
      const [title, employees, branches, daysAgo] = known ?? [
        long ? `${LONG_BUSINESS} ${i}` : `${pick(SHOPS, i)} ${pick(LAST, i)}`,
        long ? 1250 : (i % 9) + 1,
        (i % 3) + 1,
        i < 21 ? i % 6 : 9 + (i % 5),
      ]
      return {
        ...(businessesPage.items[0] as OpsOrganization),
        id: `org_${i + 1}`,
        name: title,
        ownerName: long ? LONG_PERSON : (PEOPLE[0] as Person)[0],
        employees,
        branches,
        status: i === 5 ? 'frozen' : 'active',
        lastActiveAt: at(daysAgo ?? 20),
        activity: Array.from({ length: 30 }, (_, day) =>
          29 - day < (daysAgo ?? 30) ? 0 : pick(BARS, day + i * 3 + 12),
        ),
      }
    })
    this.people = Array.from({ length: none ? 0 : long ? 1200 : 59 }, (_, i) => {
      const known = long ? undefined : PEOPLE[i]
      const [title, role, business, daysAgo] = known ?? [
        long ? `${LONG_PERSON} ${i}` : `${pick(FIRST, i)} ${pick(LAST, i)}`,
        i % 7 === 0 ? 'owner' : 'employee',
        i < 10 ? 0 : 6 + (i % 29),
        i < 46 ? i % 7 : i < 52 ? null : 12,
      ]
      const place = this.businesses[business] as OpsOrganization
      const local = title
        .toLowerCase()
        .split(' ')
        .slice(0, long ? 5 : 1)
        .join('.')
      return {
        ...(accountsPage.items[0] as OpsAccount),
        id: `usr_${i + 1}`,
        name: title,
        email: i % 11 === 10 ? null : `${local}${i > 5 ? i : ''}@contoh.id`,
        role: role as OpsAccount['role'],
        organizationId: i === 57 ? null : place.id,
        organizationName: i === 57 ? null : place.name,
        status: i === 53 || i === 54 ? 'disabled' : 'active',
        lastSignInAt: at(daysAgo as number | null),
        devices: daysAgo === null ? 0 : (i % 2) + 1,
      }
    })
    this.savers = none
      ? []
      : [
          {
            ...(accountsPage.items[0] as OpsAccount),
            id: 'sal_1',
            name: 'Maya Contoh',
            email: 'maya@contoh.id',
            role: 'user',
            organizationId: null,
            organizationName: null,
            lastSignInAt: at(0),
            devices: 1,
          },
        ]
    const [sent] = samples.getHistory.announcements.items
    const announced = (id: string, daysAgo: number, title: string, recipients: number) => ({
      ...(sent as HistoryItem),
      id,
      at: at(daysAgo) as string,
      announcement: { title, recipients },
    })
    this.log = none
      ? []
      : [
          announced('ann_2', 7, 'Libur Natal: absen tetap jalan', 58),
          announced('ann_1', 13, 'Versi 0.3.0 sudah bisa diunduh', 57),
        ]
  }

  /** `null` for what is not about the apps. */
  answer(method: string, path: string, body?: unknown): { status: number; json: object } | null {
    const { pathname, searchParams: query } = new URL(path, 'https://contoh.invalid')
    if (pathname === '/api/v1/history' && query.get('action') === 'announcement.send') {
      return { status: 200, json: this.announcements(query) }
    }
    const [, app, what] = /^\/api\/v1\/apps\/(\w+)\/(\w+)$/.exec(pathname) ?? []
    const [, , id, events] =
      /^\/api\/v1\/apps\/(\w+)\/organizations\/([^/]+)(\/events)?$/.exec(pathname) ?? []
    if (id) return this.business(id, events ? query : null)
    if (!app) return null
    if (what === 'details') return { status: 200, json: this.details(app as AppSlug) }
    if (method === 'POST') return this.act(app, body as ActionRequest)
    if (what === 'accounts') return { status: 200, json: this.accounts(app, query) }
    if (what === 'organizations') return { status: 200, json: this.organizations(query) }
    return { status: 200, json: { recipients: app === 'catatsaldo' ? 0 : this.reach(query) } }
  }

  private accounts(app: string, query: URLSearchParams): OpsAccountsPage {
    const business = query.get('organizationId')
    const all = (app === 'catatsaldo' ? this.savers : this.people).filter(
      (row) => !business || row.organizationId === business,
    )
    return this.page(all, query, (row) => `${row.name} ${row.email}`, {
      all: () => true,
      active: (row) => this.isRecent(row.lastSignInAt),
      never: (row) => row.lastSignInAt === null,
      disabled: (row) => row.status === 'disabled',
    })
  }

  private organizations(query: URLSearchParams): OpsOrganizationsPage {
    const { setup, unused, stopped } = this.needy
    const filter = query.get('filter') ?? ''
    const only = { setup, unused, stopped }[filter]
    if (only) {
      const all = new URLSearchParams(query)
      all.set('filter', 'all')
      const page = this.page(this.businesses.filter(only), all, (row) => row.name, {
        all: () => true,
      })
      return { ...page, counts: this.organizations(all).counts }
    }
    return this.page(this.businesses, query, (row) => row.name, {
      all: () => true,
      active: (row) => this.isRecent(row.lastActiveAt),
      quiet: (row) => row.status === 'active' && !this.isRecent(row.lastActiveAt, 14),
      frozen: (row) => row.status === 'frozen',
    })
  }

  /** Half of what needs a look is known by its place in the list, the rest by its days. */
  private readonly needy: Record<string, (row: OpsOrganization) => boolean> = {
    setup: ({ id }) => Number(id.slice(4)) % 4 === 2,
    unused: ({ id }) => Number(id.slice(4)) > 29,
    stopped: ({ id }) => id === 'org_4' || id === 'org_5',
    quiet: (row) => row.status === 'active' && !this.isRecent(row.lastActiveAt, 14),
  }

  private details(app: AppSlug): AppDetails {
    const { sections, repo, ...rest } =
      this.day === 'diam' && app === 'catatkerja'
        ? silentDetails
        : this.day === 'panjang' && app === 'pairdraw'
          ? longDetails
          : detailSamples[app]
    const first = this.day === 'pertama'
    const value = ({ key, unit, value }: OpsMetric) => {
      if (value === null) return null
      const filter = NEEDS[key]
      if (filter) return this.businesses.filter(this.needy[filter] ?? (() => false)).length
      if (first) return unit === 'percent' ? null : 0
      return this.day === 'panjang' && unit === 'count' ? value * 41_430 : value
    }
    return {
      ...rest,
      generatedAt: new Date(this.now).toISOString(),
      sections: sections && this.upToToday(sections, value),
      repo:
        repo && first
          ? { ...repo, downloadsThisWeek: null, downloadsDelta: null, downloadsPerDay: [] }
          : repo && { ...repo, downloadsPerDay: this.move(repo.downloadsPerDay) },
    }
  }

  /** The days of the drawings, moved so that the last one is today. */
  private move<T extends { date: string }>(days: T[]): T[] {
    return days.map((day, i) => ({
      ...day,
      date: wibDay(this.now - (days.length - 1 - i) * DAY_MS),
    }))
  }

  private upToToday(sections: OpsSection[], value = (metric: OpsMetric) => metric.value) {
    return sections.map((section) => ({
      ...section,
      metrics: section.metrics.map((metric) => ({
        ...metric,
        value: value(metric),
        ...(metric.series && {
          series: this.move(metric.series).map((day) => ({
            ...day,
            value: this.day === 'pertama' ? 0 : day.value,
          })),
        }),
      })),
    }))
  }

  private limits = new Map<string, OpsOrganizationDetail['limits']>()

  /** One business, or its history when `events` holds the page that is asked for. */
  private business(id: string, events: URLSearchParams | null) {
    const row = this.businesses.find((each) => each.id === id)
    if (!row) return fail(404, 'not_found', 'Usaha ini tidak ada.')
    if (events) return { status: 200, json: this.events(row, events) }
    const { normal, long, empty } = samples.getOrganization
    const sample = this.day === 'panjang' ? long : id === 'org_5' ? empty : normal
    const json: OpsOrganizationDetail = {
      ...sample,
      ...row,
      limits: this.limits.get(id) ?? sample.limits,
      sections: this.upToToday(sample.sections),
    }
    return { status: 200, json }
  }

  private events(row: OpsOrganization, query: URLSearchParams): OpsEventsPage {
    const { items } = samples.listOrganizationEvents.normal
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const total = row.id === 'org_5' ? 0 : 124
    // The newest day of the drawing is today; the drawing repeats itself every three days.
    const moved = Date.parse(wibDay(this.now)) - Date.parse(wibDay(Date.parse(items[0]?.at ?? '')))
    const all = Array.from({ length: total }, (_, i) => {
      const item = pick(items, i)
      return {
        ...item,
        id: `kejadian_${i + 1}`,
        at: new Date(
          Date.parse(item.at) + moved - Math.floor(i / items.length) * 3 * DAY_MS,
        ).toISOString(),
        ...(this.day === 'panjang' && {
          actorName: LONG_PERSON,
          label: `${item.label} ${LONG_BUSINESS}`,
        }),
      }
    })
    return { items: all.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total }
  }

  private isRecent(at: string | null, days = 7) {
    return at !== null && this.now - Date.parse(at) < days * DAY_MS
  }

  private page<T, F extends string>(
    rows: T[],
    query: URLSearchParams,
    words: (row: T) => string,
    filters: Record<F, (row: T) => boolean>,
  ) {
    const q = (query.get('q') ?? '').toLowerCase()
    const found = rows.filter((row) => words(row).toLowerCase().includes(q))
    const left = found.filter(filters[(query.get('filter') ?? 'all') as F])
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    const counts = Object.fromEntries(
      (Object.keys(filters) as F[]).map((name) => [name, found.filter(filters[name]).length]),
    ) as Record<F, number>
    const items = left.slice((page - 1) * pageSize, page * pageSize)
    return { items, page, pageSize, total: left.length, counts }
  }

  private reach(query: URLSearchParams) {
    const business = query.get('organizationId')
    const audience = query.get('audience')
    return this.people.filter(
      ({ organizationId, role }) =>
        (!business || organizationId === business) && (audience === 'all' || role === audience),
    ).length
  }

  private announcements(query: URLSearchParams): HistoryPage {
    const page = Number(query.get('page') ?? 1)
    const pageSize = Number(query.get('pageSize') ?? 20)
    return {
      items: this.log.slice((page - 1) * pageSize, page * pageSize),
      ...{ page, pageSize, total: this.log.length, thisMonth: this.log.length, openAlerts: 3 },
    }
  }

  /** 000000 is a wrong code, everything else is right. */
  private act(app: string, { action, totp, confirmName }: ActionRequest) {
    if (action.action === 'announcement.send') {
      if (totp === '000000') return this.wrongCode()
      const recipients = this.reach(
        new URLSearchParams({
          audience: action.audience,
          ...(action.organizationId && { organizationId: action.organizationId }),
        }),
      )
      this.note(action.title, 'ok', recipients)
      return { status: 200, json: { ok: true, recipients } }
    }
    const id = 'accountId' in action ? action.accountId : action.organizationId
    const row = [...this.businesses, ...this.people, ...this.savers].find((each) => each.id === id)
    const typed = /freeze|delete|disable/.test(action.action)
    if (typed && row?.name !== confirmName?.trim()) {
      return fail(400, 'invalid_request', 'Nama yang diketik tidak sama.', 'confirmName')
    }
    if (totp === '000000') return this.wrongCode()
    if (!row) return fail(404, 'not_found', 'Yang dituju sudah tidak ada.')
    if (action.action === 'organization.delete' && row.status !== 'frozen') {
      return fail(409, 'conflict', 'CatatKerja menolak: keadaannya sudah berbeda.')
    }
    if (action.action === 'organization.setLimits') {
      this.limits.set(row.id, { employees: action.employeeLimit, branches: action.branchLimit })
    }
    const after = <T>(rows: T[]) =>
      rows.map((each) => rowAfter(each as OpsAccount, action)).filter(Boolean) as T[]
    this.businesses = after(this.businesses)
    if (app === 'catatsaldo') this.savers = after(this.savers)
    else this.people = after(this.people)
    return { status: 200, json: { ok: true, recipients: null } }
  }

  private wrongCode() {
    return fail(403, 'totp_required', 'Kodenya salah atau sudah lewat.', 'totp')
  }

  /** For a test whose app does it without saying so. */
  note(title: string, result: HistoryItem['result'], recipients: number | null) {
    this.log.unshift({
      ...(samples.getHistory.announcements.items[0] as HistoryItem),
      id: `ann_${this.log.length + 1}`,
      at: new Date(this.now).toISOString(),
      result,
      announcement: { title, recipients },
    })
  }
}
