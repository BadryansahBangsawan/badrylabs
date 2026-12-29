/** What hq reads from the two real servers, and what the servers answer by themselves. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  ApiError,
  OpsAccountsPage,
  OpsAudience,
  OpsHealth,
  OpsOrganizationsPage,
  OpsTotals,
} from '../../packages/contract/src/index'
import { app, json, makeSaldoUser, makeUsaha, signUp, startWorld, type World } from './world'

let world: World
const APPS = ['catatkerja', 'catatsaldo'] as const

beforeAll(async () => {
  world = await startWorld()
  await makeUsaha('Alfa')
  await makeUsaha('Beta')
  await signUp('Yatim Piatu', 'yatim@e2e.test')
  for (let i = 1; i <= 6; i++) {
    await makeSaldoUser(world.db.catatsaldo, world.secrets, `saldo-${i}`, `Warga Saldo ${i}`)
  }
  await world.signInOwner()
})
afterAll(() => world?.stop())

/** What a schema of the contract does, as far as these tests use it. */
interface Schema<T> {
  safeParse(value: unknown): { data?: T; error?: { issues: unknown[] } }
}

/** The answer is what the contract says, with nothing missing and nothing on top. */
async function fits<T>(schema: Schema<T>, response: Response, status = 200): Promise<T> {
  const raw = await json<unknown>(response.clone()).catch(async () => await response.text())
  expect(response.status, JSON.stringify(raw)).toBe(status)
  const parsed = schema.safeParse(raw)
  expect(parsed.error?.issues ?? [], JSON.stringify(raw)).toEqual([])
  expect(parsed.data, 'fields the contract does not name').toEqual(raw)
  return parsed.data as T
}

const ask = (slug: (typeof APPS)[number], path: string, token = world.secrets[slug]) =>
  app(slug, `/api/ops/v1/${path}`, { token })

describe.each(APPS)('%s by itself', (slug) => {
  it('answers health with its version, and totals, in the shapes of the contract', async () => {
    const health = await fits(OpsHealth, await ask(slug, 'health'))
    expect(health.status).toBe('ok')
    expect(health.version).toMatch(/^\d+\.\d+\.\d+$/)
    const totals = await fits(OpsTotals, await ask(slug, 'totals'))
    expect(totals.accounts.total).toBe(slug === 'catatkerja' ? 5 : 6)
    expect(totals.organizations === null).toBe(slug === 'catatsaldo')
  })

  it('answers accounts and audiences in the shapes of the contract', async () => {
    for (const filter of ['all', 'active', 'never', 'disabled']) {
      await fits(OpsAccountsPage, await ask(slug, `accounts?filter=${filter}`))
    }
    for (const audience of ['all', 'owner', 'admin']) {
      await fits(OpsAudience, await ask(slug, `audience?audience=${audience}`))
    }
  })

  it('refuses a wrong or missing secret with 401 and the one error shape', async () => {
    for (const path of ['health', 'totals', 'accounts', 'audience?audience=all']) {
      expect((await fits(ApiError, await ask(slug, path, 'x'.repeat(64)), 401)).error.code).toBe(
        'unauthorized',
      )
      await fits(ApiError, await ask(slug, path, ''), 401)
    }
  })

  it('names the wrong field of a query it refuses', async () => {
    const error = await fits(ApiError, await ask(slug, 'accounts?page=0'), 400)
    expect(error.error).toMatchObject({ code: 'invalid_request', field: 'page' })
  })
})

describe('businesses of catatkerja', () => {
  it('answers them in the shape of the contract', async () => {
    const page = await fits(OpsOrganizationsPage, await ask('catatkerja', 'organizations'))
    expect(page.total).toBe(2)
    expect(page.items[0]).toMatchObject({ status: 'active', employees: 2 })
  })
})

describe('through hq', () => {
  const read = (path: string) => world.hq(`/api/v1/apps/${path}`)

  it.each(APPS)('passes the accounts of %s on, searched and in pages', async (slug) => {
    const all = await fits(OpsAccountsPage, await read(`${slug}/accounts?pageSize=2`))
    const next = await fits(OpsAccountsPage, await read(`${slug}/accounts?pageSize=2&page=2`))
    expect(all.items).toHaveLength(2)
    expect(next.items).toHaveLength(2)
    expect(new Set([...all.items, ...next.items].map((item) => item.id)).size).toBe(4)
    expect(all.total).toBeGreaterThan(4)

    const name = slug === 'catatkerja' ? 'yatim' : 'saldo 3'
    const found = await fits(OpsAccountsPage, await read(`${slug}/accounts?q=${name}`))
    expect(found.total).toBe(1)
    expect(found.items[0]?.name.toLowerCase()).toContain(name)
    const none = await fits(OpsAccountsPage, await read(`${slug}/accounts?q=tidak-ada`))
    expect(none).toMatchObject({ items: [], total: 0 })
    await fits(OpsAudience, await read(`${slug}/audience?audience=all`))
  })

  it('passes businesses on, searched, and has none for CatatSaldo', async () => {
    const found = await fits(OpsOrganizationsPage, await read('catatkerja/organizations?q=beta'))
    expect(found.items.map((item) => item.name)).toEqual(['Usaha Beta'])
    await fits(ApiError, await read('catatsaldo/organizations'), 404)
  })

  it('shows each app as up, with its version, once its jobs ran', async () => {
    const worker = await world.hqWorker().getWorker()
    await worker.scheduled({ scheduledTime: new Date() })
    const overview = await json<{ apps: { slug: string; status: string }[] }>(
      await world.hq('/api/v1/overview'),
    )
    for (const slug of APPS) {
      expect(overview.apps.find((found) => found.slug === slug)?.status).toBe('up')
      const checks = await world.db.hq
        .prepare('SELECT ok, version FROM health_checks WHERE app = ?')
        .bind(slug)
        .all<{ ok: number; version: string }>()
      expect(checks.results.at(-1)).toMatchObject({ ok: 1 })
      expect(checks.results.at(-1)?.version).toMatch(/^\d+\.\d+\.\d+$/)
    }
  })

  it('says an app with a wrong secret is not reachable, and keeps working', async () => {
    await world.restartHq({ catatkerja: 'y'.repeat(64), catatsaldo: 'z'.repeat(64) })
    for (const slug of APPS) {
      const error = await fits(ApiError, await read(`${slug}/accounts`), 503)
      expect(error.error.code).toBe('app_unavailable')
    }
    const worker = await world.hqWorker().getWorker()
    // Two failed checks in a row open the alert.
    for (const minutes of [5, 10, 15]) {
      await worker.scheduled({ scheduledTime: new Date(Date.now() + minutes * 60_000) })
    }
    const response = await world.hq('/api/v1/overview')
    expect(response.status).toBe(200)
    const overview = await json<{ apps: { slug: string; status: string }[] }>(response)
    for (const slug of APPS) {
      expect(overview.apps.find((found) => found.slug === slug)?.status).toBe('down')
    }
    await world.restartHq()
  })
})
