import type { OpsAppSlug } from '@badrylabs/contract'

export type Kind = 'pengguna' | 'usaha'

interface Filter {
  /** In the address. */
  name: string
  /** In the API. */
  value: 'active' | 'never' | 'disabled' | 'quiet' | 'frozen' | 'setup' | 'unused' | 'stopped'
  label: string
  /** Where a phone has no room for the label. */
  short?: string
  /** After the number of rows it leaves. */
  counted: string
  /** Has no number of its own in the list, so it is only shown while it is on. */
  fromApp?: true
}

export const FILTERS: Record<Kind, Filter[]> = {
  pengguna: [
    { name: 'aktif', value: 'active', label: 'Aktif', counted: 'aktif minggu ini' },
    { name: 'belum', value: 'never', label: 'Belum masuk', counted: 'belum pernah masuk' },
    { name: 'nonaktif', value: 'disabled', label: 'Nonaktif', counted: 'nonaktif' },
  ],
  usaha: [
    { name: 'aktif', value: 'active', label: 'Aktif', counted: 'aktif minggu ini' },
    { name: 'sepi', value: 'quiet', label: 'Sepi', counted: 'sepi 14 hari' },
    { name: 'beku', value: 'frozen', label: 'Dibekukan', short: 'Beku', counted: 'dibekukan' },
    {
      name: 'setup',
      value: 'setup',
      label: 'Setup belum selesai',
      fromApp: true,
      counted: 'belum selesai setup',
    },
    {
      name: 'baru',
      value: 'unused',
      label: 'Baru, belum pernah absen',
      fromApp: true,
      counted: 'baru yang belum pernah absen',
    },
    {
      name: 'berhenti',
      value: 'stopped',
      label: 'Berhenti absen 7 hari',
      fromApp: true,
      counted: 'berhenti absen 7 hari',
    },
  ],
}

export const SEARCH_MAX = 100

/** What `pengguna` shows and what is open on it. In the address, so Back and a reload work. */
export interface ControlSearch {
  lihat?: 'usaha'
  saring?: string
  cari?: string
  hal?: number
  /** The people of this business only. */
  usaha?: string
  /** The open row, as `app.id`. */
  buka?: string
  /** What the open business shows, and the page of its history. */
  tab?: 'riwayat'
  lembar?: number
}

/** The router reads `cari=123` as a number. */
const text = (raw: unknown) =>
  ['string', 'number', 'boolean'].includes(typeof raw)
    ? String(raw).slice(0, 200) || undefined
    : undefined

/** The first page has no number in the address. */
function laterPage(raw: unknown): number | undefined {
  const page = Number(raw)
  return Number.isInteger(page) && page > 1 ? page : undefined
}

export function readControlSearch(raw: Record<string, unknown>): ControlSearch {
  const kind = raw.lihat === 'usaha' ? 'usaha' : 'pengguna'
  const open = text(raw.buka)
  const history = kind === 'usaha' && open && raw.tab === 'riwayat'
  return {
    // Every key by name: the router fills a missing one from the raw address.
    lihat: kind === 'usaha' ? 'usaha' : undefined,
    saring: FILTERS[kind].find(({ name }) => name === raw.saring)?.name,
    cari: text(raw.cari)?.trim().slice(0, SEARCH_MAX) || undefined,
    hal: laterPage(raw.hal),
    usaha: kind === 'pengguna' ? text(raw.usaha) : undefined,
    buka: open,
    tab: history ? 'riwayat' : undefined,
    lembar: history ? laterPage(raw.lembar) : undefined,
  }
}

export const OPS_APPS: OpsAppSlug[] = ['catatkerja', 'catatsaldo']

export const hasAccounts = (app: string): app is OpsAppSlug =>
  OPS_APPS.some((candidate) => candidate === app)

/** Where the rows come from: only CatatKerja has businesses. */
export function sourcesOf(app: OpsAppSlug | undefined, kind: Kind, usaha?: string): OpsAppSlug[] {
  if (kind === 'usaha' || usaha) return ['catatkerja']
  return app ? [app] : OPS_APPS
}

/** CatatSaldo has no businesses, whatever the address says. */
export const possible = <T extends ControlSearch>(app: OpsAppSlug | undefined, search: T): T =>
  app === 'catatsaldo' ? { ...search, lihat: undefined, usaha: undefined } : search

export const rowName = (app: OpsAppSlug, id: string) => `${app}.${id}`

export function readRowName(name: string | undefined): { app: OpsAppSlug; id: string } | null {
  const [, app = '', id = ''] = /^(\w+)\.(.+)$/.exec(name ?? '') ?? []
  return hasAccounts(app) ? { app, id } : null
}

export const AUDIENCES = { pemilik: 'owner', admin: 'admin' } as const
export type AudienceName = keyof typeof AUDIENCES

export interface AnnouncementSearch {
  untuk?: AudienceName
  /** Only the people of this business. */
  usaha?: string
}

export const readAnnouncementSearch = (raw: Record<string, unknown>): AnnouncementSearch => ({
  untuk: raw.untuk === 'pemilik' || raw.untuk === 'admin' ? raw.untuk : undefined,
  usaha: text(raw.usaha),
})
