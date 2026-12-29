import { createDb, schema } from '@badrylabs/db'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runTick } from '../src/server/monitor/jobs'
import { at, broken, freshDatabase, monitorEnv, stubApp } from './monitor-env'

beforeEach(async () => {
  await freshDatabase()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

const queue = { send: async () => {} } as unknown as Env['ALERTS']
const jobAlerts = async (env: Env) =>
  (await createDb(env.DB).select().from(schema.alerts)).filter((a) => a.kind === 'job_failed')

/** A bucket that can be switched off. */
function bucket(env: Env) {
  const r2 = { up: false }
  const backups = {
    head: async () => null,
    put: async () => {
      if (!r2.up) throw new Error('r2 down')
    },
    list: async () => ({ objects: [] }),
    delete: async () => {},
  }
  return { r2, env: { ...env, ALERTS: queue, BACKUPS: backups as unknown as Env['BACKUPS'] } }
}

describe('a job of hq that fails', () => {
  it('stays silent after one failure and alerts once, and once when it works again', async () => {
    const { r2, env } = bucket(monitorEnv(undefined, { CATATKERJA_OPS_SECRET: undefined }))
    await expect(runTick(env, at(0))).rejects.toThrow()
    expect(await jobAlerts(env)).toEqual([])
    for (const minute of [5, 10, 15]) await expect(runTick(env, at(minute))).rejects.toThrow()
    expect(await jobAlerts(env)).toMatchObject([
      { key: 'job:backup', app: null, title: 'Cadangan database gagal', closedAt: null },
    ])
    r2.up = true
    await runTick(env, at(20))
    await runTick(env, at(25))
    expect(await jobAlerts(env)).toMatchObject([{ closedAt: at(20) }])
  })

  it('counts a totals snapshot no app answered', async () => {
    const { r2, env } = bucket(monitorEnv(stubApp(broken)))
    r2.up = true
    // NOW is 03:00 UTC; minute 55 is the hourly snapshot.
    await runTick(env, at(55))
    expect(await jobAlerts(env)).toEqual([])
    await runTick(env, at(115))
    expect(await jobAlerts(env)).toMatchObject([{ key: 'job:snapshot' }])
  })

  it('counts a GitHub read that fails, and none without a token', async () => {
    const github = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('', { status: 502 }))
    const { r2, env } = bucket(monitorEnv(undefined, { CATATKERJA_OPS_SECRET: undefined }))
    r2.up = true
    await runTick(env, at(0))
    await runTick(env, at(60))
    expect(github).not.toHaveBeenCalled()
    expect(await jobAlerts(env)).toEqual([])
    const withToken = { ...env, GITHUB_TOKEN: 'test-token' }
    await runTick(withToken, at(120))
    expect(await jobAlerts(env)).toEqual([])
    await runTick(withToken, at(180))
    expect(await jobAlerts(env)).toMatchObject([{ key: 'job:github' }])
  })
})
