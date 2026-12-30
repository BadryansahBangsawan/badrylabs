import { describe, expect, it } from 'vitest'
import { OpsAccount, OpsAccountsQuery, OpsOrganization, OpsTotals } from '../src'

describe('operations API', () => {
  it('answers accounts and organizations with exactly these fields', () => {
    expect(Object.keys(OpsAccount.shape)).toEqual([
      'id',
      'name',
      'email',
      'role',
      'organizationId',
      'organizationName',
      'status',
      'createdAt',
      'lastSignInAt',
      'devices',
    ])
    expect(Object.keys(OpsOrganization.shape)).toEqual([
      'id',
      'name',
      'ownerName',
      'employees',
      'branches',
      'status',
      'createdAt',
      'lastActiveAt',
      'activity',
    ])
  })

  it('has no organizations for an app without them', () => {
    const accounts = {
      total: 1,
      newToday: 0,
      new7d: 0,
      activeToday: 1,
      active7d: 1,
      neverSignedIn: 0,
      disabled: 0,
    }
    expect(OpsTotals.safeParse({ date: '2026-12-29', accounts, organizations: null }).success).toBe(
      true,
    )
  })

  it('reads pages from the query string and caps their size', () => {
    expect(OpsAccountsQuery.parse({ page: '2' })).toEqual({ filter: 'all', page: 2, pageSize: 20 })
    expect(OpsAccountsQuery.safeParse({ pageSize: '101' }).success).toBe(false)
  })
})
