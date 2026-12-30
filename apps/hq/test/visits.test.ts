import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { type PublicVisit, Site } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { eq } from 'drizzle-orm'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { runTick } from '../src/server/monitor/jobs'
import { siteApi } from '../src/server/site-api'
import { ownerApi } from './owner'

const db = () => createDb(env.DB)
const PHONE = 'Mozilla/5.0 (Linux; Android 14) Mobile Safari/537.36'
const visit = (body: PublicVisit | object, ip = '203.0.113.7', agent = PHONE) =>
  siteApi.request(
    '/api/public/visits',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-client-ip': ip,
        'x-client-agent': agent,
      },
      body: JSON.stringify(body),
    },
    env,
  )
const view = (path = '/'): PublicVisit => ({ type: 'view', path })
const counted = async () =>
  (await db().select().from(schema.siteVisitsDaily)).map(
    (r) => `${r.path} ${r.app || '-'} ${r.visitors}/${r.clicks}`,
  )
const salt = async () => {
  const [row] = await db()
    .select()
    .from(schema.settings)
    .where(eq(schema.settings.key, 'visit_salt'))
  return (row?.value as { salt: string } | undefined)?.salt
}

let owner: Awaited<ReturnType<typeof ownerApi>>
beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
  vi.setSystemTime(new Date('2026-12-29T05:00:00Z'))
  owner = await ownerApi()
})
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T05:00:00Z') })
  for (const table of [
    schema.siteVisitsDaily,
    schema.visitSeen,
    schema.settings,
    schema.rateLimits,
  ]) {
    await db().delete(table)
  }
})
afterEach(() => vi.useRealTimers())

describe('POST /api/public/visits', () => {
  it('counts a visitor once a day per page and once for the site, and every click', async () => {
    expect((await visit(view())).status).toBe(204)
    await Promise.all([visit(view()), visit(view()), visit(view('/en/awet'))])
    await visit(view(), '198.51.100.9')
    await visit({ type: 'click', path: '/', app: 'pairdraw' })
    await visit({ type: 'click', path: '/', app: 'pairdraw' })
    expect((await counted()).sort()).toEqual([
      '* - 2/0',
      '/ - 2/0',
      '/ pairdraw 0/2',
      '/en/awet - 1/0',
    ])
    const stored = JSON.stringify([
      await db().select().from(schema.visitSeen),
      await db().select().from(schema.siteVisitsDaily),
      await db().select().from(schema.rateLimits),
    ])
    expect(stored).not.toMatch(/203\.0\.113|198\.51|Android/)

    const site = Site.parse(await (await owner('/api/v1/site')).json())
    expect(site.visits).toMatchObject({
      thisWeek: 2,
      deltaFromLastWeek: 2,
      clicks: [{ app: 'pairdraw', count: 2 }],
    })
    expect(site.visits.line.at(-1)).toEqual({ date: '2026-12-29', value: 2 })
  })

  it('leaves out bots, unknown paths and broken bodies', async () => {
    await visit(view(), '203.0.113.7', 'Googlebot/2.1')
    await visit(view(), '203.0.113.7', '')
    await visit(view('/wp-admin'))
    expect((await visit({ type: 'nope' })).status).toBe(400)
    expect(await counted()).toEqual([])
  })

  it('empties the hashes at night and makes a new salt for the new day', async () => {
    await visit(view())
    const first = await salt()
    expect(first).toBeDefined()

    vi.setSystemTime(new Date('2026-12-29T17:00:00Z'))
    await runTick(env, new Date())
    expect(await db().select().from(schema.visitSeen)).toEqual([])
    expect(await salt()).toBeUndefined()

    await visit(view())
    expect(await salt()).toBeDefined()
    expect(await salt()).not.toBe(first)
  })

  it('keeps a click on the code apart, and both in the clicks of the app', async () => {
    await visit({ type: 'click', path: '/awet', app: 'awet' })
    await visit({ type: 'click', path: '/awet', app: 'awet', target: 'main' })
    await visit({ type: 'click', path: '/awet', app: 'awet', target: 'repo' })
    expect((await counted()).sort()).toEqual(['/awet awet 0/2', '/awet#repo awet 0/1'])
    const site = Site.parse(await (await owner('/api/v1/site')).json())
    expect(site.visits.clicks).toEqual([{ app: 'awet', count: 3 }])
  })

  it('lets a visitor store no path of their own, with or without a target', async () => {
    const click = { type: 'click', app: 'awet', target: 'repo' }
    for (const path of ['/awet#repo', '/#repo', '/rahasia', '/awet#x', '/awet?x=1']) {
      expect((await visit({ ...click, path })).status).toBe(204)
      expect((await visit({ type: 'view', path })).status).toBe(204)
    }
    expect((await visit({ ...click, path: '/awet', target: '#x' })).status).toBe(400)
    expect(await counted()).toEqual([])
  })
})
