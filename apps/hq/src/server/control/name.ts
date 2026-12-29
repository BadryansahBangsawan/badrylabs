import { OpsAccountsPage, type OpsAction, OpsOrganizationsPage } from '@badrylabs/contract'
import type { Target } from '../monitor/targets'
import { readOps } from './read'

const PAGES = 10

const plain = (name: string) => name.normalize('NFC').trim()

/**
 * Whether `typed` is the name the app has for the target at this moment. The ops API has no read
 * of one row, so it searches for the typed name and picks the row of that id. `null` when the app
 * did not answer.
 */
export async function isRealName(
  target: Target,
  action: Exclude<OpsAction, { action: 'announcement.send' }>,
  typed: string,
): Promise<boolean | null> {
  const name = plain(typed)
  if (!name) return false
  const [path, id, schema] =
    'organizationId' in action
      ? (['organizations', action.organizationId, OpsOrganizationsPage] as const)
      : (['accounts', action.accountId, OpsAccountsPage] as const)
  for (let page = 1; page <= PAGES; page++) {
    const query = { q: name.slice(0, 100), page, pageSize: 100 }
    const read = await readOps<OpsAccountsPage | OpsOrganizationsPage>(target, path, query, schema)
    if (!read) return null
    const found = read.items.find((item) => item.id === id)
    if (found) return plain(found.name) === name
    if (page * 100 >= read.total) break
  }
  return false
}
