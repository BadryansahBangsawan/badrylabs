import {
  AppSlug,
  OpsAccountsPage,
  OpsAccountsQuery,
  OpsAppSlug,
  OpsAudience,
  OpsAudienceQuery,
  OpsEventsPage,
  OpsEventsQuery,
  OpsOrganizationDetail,
  OpsOrganizationsPage,
  OpsOrganizationsQuery,
} from '@badrylabs/contract'
import { type Context, Hono } from 'hono'
import { z } from 'zod'
import { appDetails } from '../app-details'
import { APPS } from '../apps'
import type { OwnerEnv } from '../auth/guard'
import { runAction } from '../control/actions'
import { askOps } from '../control/read'
import { fail } from '../http'
import { type Target, targets } from '../monitor/targets'
import { invalid } from './reply'

/** The app of the address, or the answer that says why it cannot be asked. */
export function targetOf(c: Context<OwnerEnv>): Target | Response {
  const slug = OpsAppSlug.safeParse(c.req.param('slug'))
  if (!slug.success) return fail(c, 404, 'not_found', 'App ini tidak punya akun.')
  const target = targets(c.env).find((found) => found.slug === slug.data)
  if (target) return target
  const name = APPS.find((app) => app.slug === slug.data)?.name ?? slug.data
  return fail(c, 503, 'app_unavailable', `${name} belum disambungkan.`)
}

/** The app refused what was asked of it; anything else it says is a fault of the connection. */
const REFUSED = new Set([400, 422])

/** Passes one read of an app through to the owner. */
function passThrough<Q extends z.ZodObject, A>(path: string, query: Q, answer: z.ZodType<A>) {
  return async (c: Context<OwnerEnv>) => {
    // Personal data: no browser or proxy keeps it.
    c.header('cache-control', 'no-store')
    const target = targetOf(c)
    if (target instanceof Response) return target
    const parsed = query.safeParse(c.req.query())
    if (!parsed.success) return invalid(c, parsed.error)
    const given = parsed.data as Record<string, string | number | undefined>
    // `:id` in the path is one business. A URL resolves dot segments before the router, so it
    // is never `.` or `..`, and encoded it cannot leave its place.
    const id = c.req.param('id')
    const asked = await askOps(
      target,
      path.replace(':id', encodeURIComponent(id ?? '')),
      given,
      answer,
      path,
    )
    if ('data' in asked) return c.json(asked.data as object)
    if (id && asked.status === 404) return unknown(c)
    if (asked.status !== null && REFUSED.has(asked.status)) {
      return fail(c, 400, 'invalid_request', `${target.name} belum bisa menjawab pilihan ini.`)
    }
    return fail(c, 503, 'app_unavailable', `${target.name} belum bisa dihubungi.`)
  }
}

const unknown = (c: Context) => fail(c, 404, 'not_found', 'Usaha ini tidak ada.')

/** CatatSaldo has families, not businesses. */
const ofBusinesses =
  (read: (c: Context<OwnerEnv>) => Promise<Response>) => (c: Context<OwnerEnv>) =>
    c.req.param('slug') === 'catatsaldo'
      ? fail(c, 404, 'not_found', 'CatatSaldo tidak punya usaha.')
      : read(c)

const organizations = passThrough('organizations', OpsOrganizationsQuery, OpsOrganizationsPage)
const organization = passThrough('organizations/:id', z.object({}), OpsOrganizationDetail)
const events = passThrough('organizations/:id/events', OpsEventsQuery, OpsEventsPage)

export const appRoutes = new Hono<OwnerEnv>()
  .get('/:slug/details', async (c) => {
    c.header('cache-control', 'no-store')
    const slug = AppSlug.safeParse(c.req.param('slug'))
    if (!slug.success) return fail(c, 404, 'not_found', 'App ini tidak ada.')
    return c.json(await appDetails(c.env, slug.data))
  })
  .get('/:slug/accounts', passThrough('accounts', OpsAccountsQuery, OpsAccountsPage))
  .get('/:slug/organizations', ofBusinesses(organizations))
  .get('/:slug/organizations/:id', ofBusinesses(organization))
  .get('/:slug/organizations/:id/events', ofBusinesses(events))
  .get('/:slug/audience', passThrough('audience', OpsAudienceQuery, OpsAudience))
  .post('/:slug/actions', (c) => {
    const target = targetOf(c)
    return target instanceof Response ? target : runAction(c, target)
  })
