import { createDb, schema } from '@badrylabs/db'
import { asc } from 'drizzle-orm'
import { beforeEach, describe, expect, it } from 'vitest'
import { checkHealth } from '../src/server/monitor/health'
import { at, broken, freshDatabase, healthy, monitorEnv, stubApp } from './monitor-env'

beforeEach(freshDatabase)

const db = (env: Env) => createDb(env.DB)
const checks = (env: Env) =>
  db(env).select().from(schema.healthChecks).orderBy(asc(schema.healthChecks.id))
const alerts = (env: Env) => db(env).select().from(schema.alerts)
const events = (env: Env) => db(env).select().from(schema.events).orderBy(asc(schema.events.at))

describe('health checks', () => {
  it('asks with the secret and keeps status, version and response time', async () => {
    const app = stubApp(healthy)
    const env = monitorEnv(app)
    await checkHealth(env, at(0))
    expect(app.requests[0]?.url).toContain('/api/ops/v1/health')
    expect(app.requests[0]?.headers.get('authorization')).toBe('Bearer test-ops-secret')
    const rows = await checks(env)
    // CatatSaldo has no secret yet, so it is not checked and cannot raise an alarm.
    expect(rows).toMatchObject([
      { app: 'catatkerja', ok: true, statusCode: 200, version: '0.3.0', error: null },
    ])
    expect(rows[0]?.responseMs).toBeGreaterThanOrEqual(0)
  })

  it('gives up on an app that hangs', async () => {
    const env = monitorEnv(stubApp(() => new Promise<Response>(() => {})))
    await checkHealth(env, at(0), 20)
    expect(await checks(env)).toMatchObject([{ ok: false, error: 'timeout', statusCode: null }])
  })

  it('opens an alert at the second failure in a row and closes it at the first success', async () => {
    const app = stubApp(broken)
    const env = monitorEnv(app)
    await checkHealth(env, at(0))
    expect(await alerts(env)).toHaveLength(0)
    await checkHealth(env, at(5))
    await checkHealth(env, at(10))
    expect(await alerts(env)).toMatchObject([
      { key: 'down:catatkerja', kind: 'server_down', app: 'catatkerja', closedAt: null },
    ])
    app.reply = healthy
    await checkHealth(env, at(15))
    expect(await alerts(env)).toMatchObject([{ key: 'down:catatkerja', closedAt: at(15) }])
    expect((await events(env)).map((e) => [e.kind, e.app])).toEqual([
      ['down', 'catatkerja'],
      ['up', 'catatkerja'],
    ])
  })

  it('does not alarm for failures that are not in a row', async () => {
    const app = stubApp(broken)
    const env = monitorEnv(app)
    for (const [minute, reply] of [broken, healthy, broken].entries()) {
      app.reply = reply
      await checkHealth(env, at(minute * 5))
    }
    expect(await alerts(env)).toHaveLength(0)
  })
})
