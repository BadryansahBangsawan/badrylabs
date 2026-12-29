import { env } from 'cloudflare:workers'
import { Heartbeat } from '@badrylabs/contract'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../src/server/api'
import { runTick } from '../src/server/monitor/jobs'
import { at, freshDatabase, monitorEnv, NOW } from './monitor-env'

beforeEach(async () => {
  await freshDatabase()
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})

const read = async () =>
  Heartbeat.parse(await (await api.request('/api/heartbeat', {}, env)).json())

describe('GET /api/heartbeat', () => {
  it('says nothing has run yet', async () => {
    expect(await read()).toEqual({ lastRunAt: null, ageSeconds: null })
  })

  it('gives the time of the last run and how long ago that was', async () => {
    await runTick(monitorEnv(), at(-20))
    expect(await read()).toEqual({ lastRunAt: at(-20).toISOString(), ageSeconds: 1200 })
  })

  it('does not count a run whose checks or alerts failed', async () => {
    const env = monitorEnv(undefined, { CATATKERJA_OPS_SECRET: 'x' })
    const broken = { ...env, ALERTS: null as never, DB: env.DB }
    await env.DB.prepare(
      "INSERT INTO alerts(id,key,kind,title,detail,opened_at) VALUES ('a','k','quota','t','d',0)",
    ).run()
    await expect(runTick(broken, NOW)).rejects.toThrow()
    expect((await read()).lastRunAt).toBeNull()
  })
})
