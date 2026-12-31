import type { OpsAccount, OpsAction, OpsAppSlug, OpsOrganization } from '@badrylabs/contract'
import { type Kind, sourcesOf } from './control-search'

/** More than the drawing shows: with six, 1.200 people were 200 pages. */
export const ROWS_PER_PAGE = 20
/** Per app when two of them are on one screen. */
export const ROWS_PER_APP = 5

export type Row = OpsAccount | OpsOrganization
export const isBusiness = (row: Row): row is OpsOrganization => 'employees' in row

/** A page of people or of businesses. */
export interface RowsPage {
  items: Row[]
  pageSize: number
  total: number
  counts: { all: number } & Partial<Record<string, number>>
}

export interface ListInput {
  app: OpsAppSlug
  kind: Kind
  saring?: string
  cari?: string
  usaha?: string
  page?: number
  pageSize?: number
}

/** The lists of one screen, one per app. */
export function listsOf(
  app: OpsAppSlug | undefined,
  kind: Kind,
  { saring, cari, usaha, hal }: { saring?: string; cari?: string; usaha?: string; hal?: number },
): ListInput[] {
  const apps = sourcesOf(app, kind, usaha)
  const paging = apps.length === 1 ? { page: hal } : { pageSize: ROWS_PER_APP }
  return apps.map((source) => ({ app: source, kind, saring, cari, usaha, ...paging }))
}

/** What an answered action made of a row; `null` when the row is gone. */
export function rowAfter(row: Row, action: OpsAction): Row | null {
  if (action.action === 'announcement.send') return row
  const id = 'accountId' in action ? action.accountId : action.organizationId
  if (row.id !== id) return row
  switch (action.action) {
    case 'organization.delete':
    case 'account.delete':
      return null
    case 'organization.freeze':
      return { ...row, status: 'frozen' } as OpsOrganization
    case 'account.disable':
      return { ...row, status: 'disabled', devices: 0 } as OpsAccount
    case 'account.signOut':
      return { ...row, devices: 0 } as OpsAccount
    case 'organization.setLimits': {
      const limits = { employees: action.employeeLimit, branches: action.branchLimit }
      // Only the second read of a business has them.
      return 'limits' in row ? Object.assign({}, row, { limits }) : row
    }
    case 'organization.activate':
    case 'account.enable':
      return { ...row, status: 'active' }
    default:
      return row
  }
}
