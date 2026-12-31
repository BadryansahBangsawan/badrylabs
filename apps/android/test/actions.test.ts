import type {
  OpsAccount,
  OpsAppSlug,
  OpsOrganization,
  OpsOrganizationDetail,
} from '@badrylabs/contract'
import { expect, test } from 'vitest'
import { accountActions, businessActions } from '../../hq/src/lib/control-actions'

/**
 * What the web dashboard offers for every kind of row, with its words. `DeedTest` of the app reads
 * the file and must offer the same. Rewrite it with `vitest run apps/android -u`.
 */
const at = '2026-08-12T03:00:00Z'

const business = (status: OpsOrganization['status']): OpsOrganization => ({
  ...{ id: 'org-1', name: 'Toko Contoh', ownerName: 'Rina', employees: 1234, branches: 2, status },
  ...{ createdAt: at, lastActiveAt: at, activity: [] },
})

function* accounts(): Generator<OpsAccount> {
  for (const status of ['active', 'disabled'] as const) {
    for (const name of ['Rina', ' ']) {
      for (const email of ['rina@contoh.id', null]) {
        for (const organizationId of ['org-1', null]) {
          yield {
            ...{ id: 'acc-1', name, email, status, organizationId, role: 'user' },
            organizationName: organizationId && 'Toko Contoh',
            ...{ createdAt: at, lastSignInAt: at, devices: 1 },
          }
        }
      }
    }
  }
}

const said = (specs: ReturnType<typeof businessActions>) =>
  specs.map(({ action, label, title, text, busy, danger = false, typed, done }) => ({
    ...{ action, label, title, text, busy, danger, typed: typed ?? null, done },
  }))

test('the app is told what the web dashboard offers', async () => {
  const businesses = (['active', 'frozen'] as const).flatMap((status) => {
    const row = business(status)
    // Only the details of a business say what it may have, so without them there is nothing to change.
    const offers: (OpsOrganizationDetail['limits'] | null)[] = [
      null,
      { employees: 2500, branches: 3 },
    ]
    return offers.map((limits) => ({
      ...{ app: 'catatkerja', row, limits },
      actions: said(businessActions(row, limits ?? undefined)),
    }))
  })
  const apps: OpsAppSlug[] = ['catatkerja', 'catatsaldo']
  const people = apps.flatMap((app) =>
    [...accounts()].map((row) => ({ app, row, actions: said(accountActions(app, row)) })),
  )
  await expect(`${JSON.stringify({ businesses, people }, null, 2)}\n`).toMatchFileSnapshot(
    '../app/src/test/resources/web-actions.json',
  )
})
