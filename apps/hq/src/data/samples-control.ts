/** Invented people and businesses that can be searched and changed. Never part of a normal build. */
import type {
  ActionRequest,
  ApiError,
  HistoryItem,
  HistoryPage,
  OpsAccount,
  OpsAccountsPage,
  OpsOrganization,
  OpsOrganizationsPage,
} from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { rowAfter } from '../lib/control-rows'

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

  constructor(name: string | undefined, now: number) {
    this.now = now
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
    if (!app) return null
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
    return this.page(this.businesses, query, (row) => row.name, {
      all: () => true,
      active: (row) => this.isRecent(row.lastActiveAt),
      quiet: (row) => row.status === 'active' && !this.isRecent(row.lastActiveAt, 14),
      frozen: (row) => row.status === 'frozen',
    })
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
