import { env } from 'cloudflare:workers'
import { ApiError, OpsAccountsPage, OpsAudience, OpsOrganizationsPage } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { createDb, schema } from '@badrylabs/db'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LIMITS } from '../src/server/control/read'
import { freshDatabase, monitorEnv, type Reply, stubApp } from './monitor-env'
import { ownerApi } from './owner'

let call: Awaited<ReturnType<typeof ownerApi>>
const real = { ...LIMITS }
beforeEach(async () => {
  await freshDatabase()
  call = await ownerApi()
  LIMITS.readMs = 40
})
afterEach(() => {
  Object.assign(LIMITS, real)
  vi.restoreAllMocks()
})

const accounts = samples.listAccounts.normal
const organizations = samples.listOrganizations.normal
const json =
  (body: unknown, status = 200) =>
  () =>
    Response.json(body, { status })

const ask = async (path: string, reply: Reply, extra: Partial<Env> = {}) => {
  const app = stubApp(reply)
  const response = await call(`/api/v1/apps/${path}`, {}, monitorEnv(app, extra))
  return { app, response, body: await response.json() }
}
const code = (body: unknown) => ApiError.parse(body).error.code

describe('reading an app', () => {
  it('passes the accounts through with the search, the secret and no cache', async () => {
    const { app, response, body } = await ask(
      'catatkerja/accounts?q=rina&filter=never&page=2',
      json(accounts),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(OpsAccountsPage.parse(body)).toEqual(accounts)
    const [sent] = app.requests
    expect(sent?.url).toBe('https://ops/api/ops/v1/accounts?q=rina&filter=never&page=2&pageSize=20')
    expect(sent?.headers.get('authorization')).toBe('Bearer test-ops-secret')
  })

  it('passes the businesses and the audience through', async () => {
    const list = await ask('catatkerja/organizations', json(organizations))
    expect(OpsOrganizationsPage.parse(list.body)).toEqual(organizations)
    const audience = await ask('catatkerja/audience?audience=owner', json({ recipients: 7 }))
    expect(OpsAudience.parse(audience.body)).toEqual({ recipients: 7 })
    expect(audience.app.requests[0]?.url).toBe('https://ops/api/ops/v1/audience?audience=owner')
    const one = await ask(
      'catatkerja/audience?audience=all&organizationId=org_1',
      json({ recipients: 6 }),
    )
    expect(one.app.requests[0]?.url).toBe(
      'https://ops/api/ops/v1/audience?audience=all&organizationId=org_1',
    )
  })

  it('drops fields the contract does not have', async () => {
    const extra = {
      ...accounts,
      secret: 'x',
      items: accounts.items.map((item) => ({ ...item, salary: 5_000_000, selfie: 'x' })),
    }
    const { body } = await ask('catatkerja/accounts', json(extra))
    expect(body).toEqual(accounts)
  })

  it('refuses an answer that breaks the contract, without asking again', async () => {
    for (const reply of [json({ items: [{ id: 'x' }] }), () => new Response('<html>')]) {
      const { app, response, body } = await ask('catatkerja/accounts', reply)
      expect(response.status).toBe(503)
      expect(code(body)).toBe('app_unavailable')
      expect(app.requests).toHaveLength(1)
    }
  })

  it('asks a slow or failing app once more, then says so', async () => {
    const hangs = () => new Promise<Response>(() => {})
    for (const reply of [hangs, json({}, 500)]) {
      const { app, response, body } = await ask('catatkerja/accounts', reply)
      expect(response.status).toBe(503)
      expect(code(body)).toBe('app_unavailable')
      expect(app.requests).toHaveLength(2)
    }
    let calls = 0
    const once = () => (++calls === 1 ? new Response('', { status: 502 }) : Response.json(accounts))
    expect((await ask('catatkerja/accounts', once)).response.status).toBe(200)
  })

  it('does not ask again after a refusal', async () => {
    const { app, response } = await ask('catatkerja/accounts', json({}, 401))
    expect(response.status).toBe(503)
    expect(app.requests).toHaveLength(1)
  })

  it('says an app without a secret is not set up, and asks nobody', async () => {
    const { app, response, body } = await ask('catatkerja/accounts', json(accounts), {
      CATATKERJA_OPS_SECRET: undefined,
    })
    expect(response.status).toBe(503)
    expect(ApiError.parse(body).error.message).toContain('belum disambungkan')
    expect(app.requests).toHaveLength(0)
  })

  it('knows which apps have accounts and businesses, and checks the question', async () => {
    expect((await ask('pairdraw/accounts', json(accounts))).response.status).toBe(404)
    expect((await ask('catatsaldo/organizations', json(organizations))).response.status).toBe(404)
    expect((await ask('catatkerja/accounts?pageSize=500', json(accounts))).response.status).toBe(
      400,
    )
    expect((await ask('catatkerja/audience?audience=x', json(accounts))).response.status).toBe(400)
  })

  it('is only for the owner', async () => {
    const { api } = await import('../src/server/api')
    for (const path of ['accounts', 'organizations', 'audience?audience=all']) {
      const response = await api.request(`https://hq.test/api/v1/apps/catatkerja/${path}`, {}, env)
      expect(response.status).toBe(401)
    }
  })

  it('stores nothing and logs no name, address or search', async () => {
    const lines: string[] = []
    for (const level of ['log', 'warn', 'error'] as const) {
      vi.spyOn(console, level).mockImplementation((line) => void lines.push(String(line)))
    }
    await ask('catatkerja/accounts?q=rina', json(accounts))
    await ask('catatkerja/accounts?q=rina', json({ items: accounts.items }))
    expect(lines.join('\n')).toContain('ops read failed')
    expect(lines.join('\n')).not.toMatch(/rina|contoh\.id|Sinar Pagi/i)
    expect(await createDb(env.DB).select().from(schema.auditLog)).toEqual([])
  })
})
