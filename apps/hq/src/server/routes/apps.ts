import {
  OpsAccountsPage,
  OpsAccountsQuery,
  OpsAppSlug,
  OpsAudience,
  OpsAudienceQuery,
  OpsOrganizationsPage,
  OpsOrganizationsQuery,
} from '@badrylabs/contract'
import { type Context, Hono } from 'hono'
import type { z } from 'zod'
import { APPS } from '../apps'
import type { OwnerEnv } from '../auth/guard'
import { runAction } from '../control/actions'
import { readOps } from '../control/read'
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

/** Passes one read of an app through to the owner. */
function passThrough<Q extends z.ZodObject, A>(path: string, query: Q, answer: z.ZodType<A>) {
  return async (c: Context<OwnerEnv>) => {
    // Personal data: no browser or proxy keeps it.
    c.header('cache-control', 'no-store')
    const target = targetOf(c)
    if (target instanceof Response) return target
    const asked = query.safeParse(c.req.query())
    if (!asked.success) return invalid(c, asked.error)
    const given = asked.data as Record<string, string | number | undefined>
    const read = await readOps(target, path, given, answer)
    if (read === null) {
      return fail(c, 503, 'app_unavailable', `${target.name} belum bisa dihubungi.`)
    }
    return c.json(read as object)
  }
}

const organizations = passThrough('organizations', OpsOrganizationsQuery, OpsOrganizationsPage)

export const appRoutes = new Hono<OwnerEnv>()
  .get('/:slug/accounts', passThrough('accounts', OpsAccountsQuery, OpsAccountsPage))
  .get('/:slug/organizations', (c) =>
    c.req.param('slug') === 'catatsaldo'
      ? fail(c, 404, 'not_found', 'CatatSaldo tidak punya usaha.')
      : organizations(c),
  )
  .get('/:slug/audience', passThrough('audience', OpsAudienceQuery, OpsAudience))
  .post('/:slug/actions', (c) => {
    const target = targetOf(c)
    return target instanceof Response ? target : runAction(c, target)
  })
