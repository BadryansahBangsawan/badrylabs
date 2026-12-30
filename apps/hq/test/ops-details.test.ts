import { env } from 'cloudflare:workers'
import { ApiError, OpsEventsPage, OpsOrganizationDetail } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  organizationDetail,
  organizationEvents,
} from '../../../packages/contract/src/samples-details'
import { LIMITS } from '../src/server/control/read'
import { freshDatabase, monitorEnv, type Reply, stubApp } from './monitor-env'
import { ownerApi } from './owner'

let call: Awaited<ReturnType<typeof ownerApi>>
const real = { ...LIMITS }
beforeEach(async () => {
  await freshDatabase()
  call = await ownerApi()
  LIMITS.readMs = 40
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  Object.assign(LIMITS, real)
  vi.restoreAllMocks()
})

const business = { ...samples.listOrganizations.normal.items[0], ...organizationDetail }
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

describe('one business', () => {
  it('passes the detail and the history through, never cached', async () => {
    const one = await ask('catatkerja/organizations/org_1', json(business))
    expect(one.response.status).toBe(200)
    expect(one.response.headers.get('cache-control')).toBe('no-store')
    expect(OpsOrganizationDetail.parse(one.body)).toEqual(business)
    expect(one.app.requests[0]?.url).toBe('https://ops/api/ops/v1/organizations/org_1?')

    const events = await ask(
      'catatkerja/organizations/org_1/events?page=2',
      json(organizationEvents),
    )
    expect(events.response.headers.get('cache-control')).toBe('no-store')
    expect(OpsEventsPage.parse(events.body)).toEqual(organizationEvents)
    expect(events.app.requests[0]?.url).toBe(
      'https://ops/api/ops/v1/organizations/org_1/events?page=2&pageSize=20',
    )
  })

  it('keeps the id inside its place in the path', async () => {
    const { app } = await ask('catatkerja/organizations/a%2F..%2Fb%3Fx%3D1', json(business))
    expect(app.requests[0]?.url).toBe('https://ops/api/ops/v1/organizations/a%2F..%2Fb%3Fx%3D1?')
  })

  it('says an unknown id is not there, not that the app is down', async () => {
    for (const path of ['org_x', 'org_x/events']) {
      const { app, response, body } = await ask(`catatkerja/organizations/${path}`, json({}, 404))
      expect(response.status).toBe(404)
      expect(code(body)).toBe('not_found')
      expect(app.requests).toHaveLength(1)
    }
  })

  it('has nothing for CatatSaldo, and says when an app is not set up or answers badly', async () => {
    for (const path of ['org_1', 'org_1/events']) {
      const saldo = await ask(`catatsaldo/organizations/${path}`, json(business))
      expect(saldo.response.status).toBe(404)
      const unset = await ask(`catatkerja/organizations/${path}`, json(business), {
        CATATKERJA_OPS_SECRET: undefined,
      })
      expect(unset.response.status).toBe(503)
      expect(unset.app.requests).toHaveLength(0)
      const wrong = await ask(`catatkerja/organizations/${path}`, json({ id: 'x' }))
      expect(wrong.response.status).toBe(503)
      expect(code(wrong.body)).toBe('app_unavailable')
    }
  })

  it('is only for the owner', async () => {
    const { api } = await import('../src/server/api')
    for (const path of ['organizations/org_1', 'organizations/org_1/events', 'details']) {
      const response = await api.request(`https://hq.test/api/v1/apps/catatkerja/${path}`, {}, env)
      expect(response.status).toBe(401)
    }
  })

  it('answers a filter the app refuses as a bad request, not as an outage', async () => {
    const list = 'catatkerja/organizations?filter=stopped'
    for (const status of [400, 422]) {
      const { app, response, body } = await ask(list, json({}, status))
      expect(response.status).toBe(400)
      expect(code(body)).toBe('invalid_request')
      expect(app.requests[0]?.url).toContain('filter=stopped')
    }
    // A wrong secret is ours to fix, so it still reads as not reachable.
    expect((await ask(list, json({}, 401))).response.status).toBe(503)
  })
})
