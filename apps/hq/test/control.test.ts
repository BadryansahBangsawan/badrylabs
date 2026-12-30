import {
  HistoryPage,
  type OpsAccount,
  OpsAccountsPage,
  type OpsAction,
  OpsAudience,
  type OpsOrganization,
  OpsOrganizationsPage,
} from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { describe, expect, it } from 'vitest'
import { ApiFailure } from '../src/data/answer'
import { SampleControl } from '../src/data/samples-control'
import { accountActions, businessActions, isUnknown, whyRefused } from '../src/lib/control-actions'
import { listsOf, rowAfter } from '../src/lib/control-rows'
import {
  possible,
  readAnnouncementSearch,
  readControlSearch,
  readRowName,
  rowName,
} from '../src/lib/control-search'
import { formatDaysAgo } from '../src/lib/format'

const person = samples.listAccounts.normal.items[0] as OpsAccount
const business = samples.listOrganizations.normal.items[0] as OpsOrganization
const names = (specs: { action: OpsAction }[]) => specs.map(({ action }) => action.action)

describe('the address of pengguna', () => {
  const read = (query: object) =>
    JSON.parse(JSON.stringify(readControlSearch(query as Record<string, unknown>)))

  it('keeps what the screen knows and drops the rest', () => {
    const all = { lihat: 'usaha', saring: 'beku', cari: ' toko ', hal: 3, buka: 'catatkerja.org_1' }
    expect(read({ ...all, x: 1 })).toEqual({ ...all, cari: 'toko' })
    // A filter of the other list, a first page and a business inside businesses mean nothing.
    expect(read({ lihat: 'x', saring: 'beku', hal: 1 })).toEqual({})
    expect(read({ lihat: 'usaha', usaha: 'org_1' })).toEqual({ lihat: 'usaha' })
  })

  it('takes a search that looks like a number, and cuts an endless one', () => {
    expect(read({ cari: 123 })).toEqual({ cari: '123' })
    expect(read({ cari: 'a'.repeat(500) }).cari).toHaveLength(100)
  })

  it('names a row with its app', () => {
    expect(readRowName(rowName('catatsaldo', 'a.b'))).toEqual({ app: 'catatsaldo', id: 'a.b' })
    for (const wrong of [undefined, 'usr_1', 'pairdraw.usr_1', 'catatkerja.']) {
      expect(readRowName(wrong)).toBeNull()
    }
  })

  it('asks every app that has the rows, and only CatatKerja for businesses', () => {
    const apps = (...input: Parameters<typeof listsOf>) => listsOf(...input).map(({ app }) => app)
    expect(apps(undefined, 'pengguna', {})).toEqual(['catatkerja', 'catatsaldo'])
    expect(apps(undefined, 'usaha', {})).toEqual(['catatkerja'])
    expect(apps(undefined, 'pengguna', { usaha: 'org_1' })).toEqual(['catatkerja'])
    expect(possible('catatsaldo', { lihat: 'usaha' }).lihat).toBeUndefined()
  })

  it('reads who an announcement is for', () => {
    expect(readAnnouncementSearch({ untuk: 'admin', usaha: 7 })).toEqual({
      ...{ untuk: 'admin', usaha: '7' },
    })
    expect(readAnnouncementSearch({ untuk: 'owner' }).untuk).toBeUndefined()
  })
})

describe('the actions on offer', () => {
  it('are those the app has for this account', () => {
    expect(names(accountActions('catatkerja', person))).toEqual([
      'account.signOut',
      'account.sendPasswordReset',
      'account.disable',
    ])
    // CatatKerja deletes only an account without a business.
    const alone = { ...person, organizationId: null, organizationName: null }
    expect(names(accountActions('catatkerja', alone))).toContain('account.delete')
    expect(names(accountActions('catatsaldo', alone))).toEqual([
      'account.signOut',
      'account.disable',
      'account.delete',
    ])
    expect(names(accountActions('catatsaldo', { ...alone, status: 'disabled' }))).toEqual([
      'account.enable',
      'account.delete',
    ])
    expect(names(accountActions('catatkerja', { ...person, email: null }))).not.toContain(
      'account.sendPasswordReset',
    )
  })

  it('ask for the name exactly where hq does', () => {
    const everything = [
      ...accountActions('catatsaldo', person),
      ...accountActions('catatsaldo', { ...person, status: 'disabled' }),
      ...businessActions(business),
      ...businessActions({ ...business, status: 'frozen' }),
    ]
    for (const { action, typed } of everything) {
      expect(Boolean(typed), action.action).toBe(/freeze|disable|delete/.test(action.action))
    }
  })
})

describe('an answer to an action', () => {
  const failure = (status: number, code: ApiFailure['code'], field?: string, wait?: number) =>
    new ApiFailure(status, code, 'x', field, wait)

  it('is unknown without an answer, and never when the app refused', () => {
    expect(isUnknown(new TypeError('Failed to fetch'))).toBe(true)
    expect(isUnknown(failure(503, 'app_unavailable'))).toBe(true)
    expect(isUnknown(failure(409, 'conflict', 'Idempotency-Key'))).toBe(true)
    expect(isUnknown(failure(409, 'conflict'))).toBe(false)
    expect(isUnknown(failure(403, 'totp_required', 'totp'))).toBe(false)
  })

  it('says what to do about a refusal', () => {
    const why = (status: number, action: OpsAction['action'], wait?: number) =>
      whyRefused(failure(status, 'conflict', undefined, wait), 'catatkerja', action)
    expect(why(409, 'organization.delete')).toContain('Bekukan dulu')
    expect(why(404, 'account.signOut')).toContain('nggak ada di CatatKerja')
    expect(why(422, 'announcement.send')).toContain('Perbarui servernya')
    expect(why(429, 'account.signOut')).toContain('Tunggu')
    // hq counts the codes itself: the same dialog may go on after the wait.
    expect(why(429, 'account.signOut', 30)).toBeNull()
  })

  it('changes only its own row', () => {
    const freeze = { action: 'organization.freeze', organizationId: business.id } as const
    expect(rowAfter(business, freeze)).toMatchObject({ status: 'frozen' })
    expect(rowAfter({ ...business, id: 'org_9' }, freeze)).toMatchObject({ status: 'active' })
    expect(rowAfter(person, { action: 'account.delete', accountId: person.id })).toBeNull()
  })
})

describe('the sample apps', () => {
  it.each([undefined, 'pertama', 'panjang'])('%s follow the contract', (name) => {
    const control = new SampleControl(name, Date.parse('2026-12-29T12:45:00Z'))
    const read = (path: string) => control.answer('GET', path)?.json
    const people = read('/api/v1/apps/catatkerja/accounts?filter=never&page=1&pageSize=6')
    expect(OpsAccountsPage.parse(people)).toEqual(people)
    const shops = read('/api/v1/apps/catatkerja/organizations?q=toko')
    expect(OpsOrganizationsPage.parse(shops)).toEqual(shops)
    const reach = read('/api/v1/apps/catatkerja/audience?audience=all')
    expect(OpsAudience.parse(reach)).toEqual(reach)
    const sent = read('/api/v1/history?action=announcement.send')
    expect(HistoryPage.parse(sent)).toEqual(sent)
  })
})

it('says how many days ago in WIB', () => {
  const now = Date.parse('2026-12-29T17:30:00Z')
  const ago = (at: string) => formatDaysAgo(at, now)
  expect(ago('2026-12-29T17:10:00Z')).toBe('Hari ini')
  expect(ago('2026-12-29T16:50:00Z')).toBe('Kemarin')
  expect(ago('2026-12-12T03:00:00Z')).toBe('18 hari lalu')
  expect(ago('2026-08-12T03:00:00Z')).toBe('12 Agu 2026')
})
