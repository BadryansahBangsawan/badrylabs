import { samples } from '@badrylabs/contract/samples'
import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it } from 'vitest'
import { snapshotTotals } from '../src/server/monitor/snapshot'
import { broken, freshDatabase, monitorEnv, stubApp } from './monitor-env'

beforeEach(freshDatabase)

const totals = samples.opsTotals.normal
const metrics = async (env: Env) => {
  const rows = await createDb(env.DB).select().from(schema.dailyMetrics)
  return Object.fromEntries(rows.map((row) => [`${row.app} ${row.day} ${row.metric}`, row.value]))
}

describe('daily snapshot of totals', () => {
  it('stores the numbers under the WIB day of the run, and a later run replaces them', async () => {
    const app = stubApp(() => Response.json({ ...totals, date: '2026-12-30' }))
    const env = monitorEnv(app)
    // 18:00 UTC is already 30 December in Jakarta.
    await snapshotTotals(env, new Date('2026-12-29T18:00:00Z'))
    expect(await metrics(env)).toMatchObject({
      'catatkerja 2026-12-30 accounts_total': 59,
      'catatkerja 2026-12-30 active_7d': 41,
      'catatkerja 2026-12-30 organizations_quiet_14d': 4,
    })
    app.reply = () =>
      Response.json({ ...totals, date: '2026-12-30', accounts: { ...totals.accounts, total: 60 } })
    await snapshotTotals(env, new Date('2026-12-29T19:00:00Z'))
    expect((await metrics(env))['catatkerja 2026-12-30 accounts_total']).toBe(60)
    expect(Object.keys(await metrics(env))).toHaveLength(11)
  })

  it('tries a failed read once more and writes nothing from a bad answer', async () => {
    const app = stubApp(broken)
    const env = monitorEnv(app)
    await snapshotTotals(env, new Date('2026-12-29T03:00:00Z'))
    expect(app.requests).toHaveLength(2)
    expect(await metrics(env)).toEqual({})
  })
})
