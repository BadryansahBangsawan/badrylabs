import { createDb, schema } from '@badrylabs/db'
import { asc } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type CloudflareUse, syncCloudflare } from '../src/server/monitor/cloudflare'
import { runTick } from '../src/server/monitor/jobs'
import { readSetting } from '../src/server/site'
import { at, freshDatabase, monitorEnv } from './monitor-env'

const KERJA_DB = '13257602-996e-48d1-bde4-702a66607dd6'

/** What the account used, as the stub reports it. */
const used = {
  hour: { requests: 1000, errors: 5 },
  usual: { requests: 100_000, errors: 500 },
  monthRequests: 400_000,
  databaseBytes: 12_000_000,
  photoBytes: 8_000_000,
}
let account: typeof used
let failing: string | null

const invocations = ({ requests, errors }: { requests: number; errors: number }) => [
  {
    sum: { requests, errors },
    quantiles: { cpuTimeP50: 900, cpuTimeP99: 4000 },
    dimensions: { scriptName: 'catatkerja-api' },
  },
]

/** Answers in the shape of the GraphQL Analytics API, one product per request. */
const cloudflare = async (_: unknown, init?: RequestInit) => {
  const { query } = JSON.parse(String(init?.body)) as { query: string }
  const answer = (part: object) =>
    Response.json({ data: { viewer: { accounts: [part] } }, errors: null })
  if (failing && query.includes(failing)) {
    return Response.json({ data: null, errors: [{ message: 'does not have access to the path' }] })
  }
  if (query.includes('workersInvocationsAdaptive')) {
    return answer({
      hour: invocations(account.hour),
      day: invocations({ requests: 20_000, errors: 4 }),
      usual: invocations(account.usual),
      month: invocations({ requests: account.monthRequests, errors: 100 }),
    })
  }
  if (query.includes('d1AnalyticsAdaptiveGroups')) {
    return answer({
      rows: [{ sum: { rowsRead: 5000, rowsWritten: 60 }, dimensions: { databaseId: KERJA_DB } }],
      storage: [
        {
          max: { databaseSizeBytes: account.databaseBytes },
          dimensions: { databaseId: KERJA_DB, date: '2026-12-29' },
        },
      ],
    })
  }
  if (query.includes('kvOperationsAdaptiveGroups')) {
    return answer({
      operations: [{ sum: { requests: 70 }, dimensions: { actionType: 'read' } }],
      storage: [
        { max: { byteCount: 2048 }, dimensions: { namespaceId: 'n1', date: '2026-12-29' } },
      ],
    })
  }
  return answer({
    operations: [
      { sum: { requests: 9 }, dimensions: { actionType: 'PutObject' } },
      { sum: { requests: 30 }, dimensions: { actionType: 'GetObject' } },
      { sum: { requests: 4 }, dimensions: { actionType: 'DeleteObject' } },
    ],
    storage: [
      {
        max: { payloadSize: account.photoBytes, metadataSize: 0 },
        dimensions: { bucketName: 'catatkerja-media', datetime: '2026-12-29T02:00:00Z' },
      },
    ],
  })
}

const env = () =>
  monitorEnv(undefined, { CLOUDFLARE_ANALYTICS_TOKEN: 'test-token', CLOUDFLARE_ACCOUNT_ID: 'acc' })
const sync = (minute = 0) => syncCloudflare(env(), at(minute))
const stored = async () => (await readSetting(env(), 'cloudflare')) as CloudflareUse
const alerts = (kind: string) =>
  createDb(env().DB)
    .select()
    .from(schema.alerts)
    .orderBy(asc(schema.alerts.openedAt))
    .then((rows) => rows.filter((row) => row.kind === kind))

beforeEach(async () => {
  await freshDatabase()
  account = structuredClone(used)
  failing = null
  vi.spyOn(globalThis, 'fetch').mockImplementation(cloudflare)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe('Cloudflare use', () => {
  it('keeps requests, errors, CPU, rows and storage per resource', async () => {
    expect(await sync()).toBe(true)
    const use = await stored()
    expect(use.workers?.month['catatkerja-api']).toEqual({ requests: 400_000, errors: 100 })
    expect(use.workers?.cpu['catatkerja-api']).toEqual({ p50: 900, p99: 4000 })
    expect(use.d1).toMatchObject({
      rows: { [KERJA_DB]: { read: 5000, written: 60 } },
      bytes: { [KERJA_DB]: 12_000_000 },
    })
    expect(use.kv).toMatchObject({ reads: 70, writes: 0, bytes: 2048 })
    expect(use.r2).toMatchObject({
      classA: 9,
      classB: 30,
      bytes: { 'catatkerja-media': 8_000_000 },
    })
    expect(await createDb(env().DB).select().from(schema.alerts)).toEqual([])
  })

  it('keeps the last good value and its time of a part that fails', async () => {
    await sync()
    failing = 'd1AnalyticsAdaptiveGroups'
    account.photoBytes = 9
    expect(await sync(60)).toBe(false)
    const use = await stored()
    expect(use.d1).toMatchObject({ at: at(0).toISOString(), bytes: { [KERJA_DB]: 12_000_000 } })
    expect(use.r2).toMatchObject({ at: at(60).toISOString(), bytes: { 'catatkerja-media': 9 } })
  })

  it('is read by the run at the top of an hour only', async () => {
    const tick = { ...env(), ALERTS: { send: async () => {} } as unknown as Env['ALERTS'] }
    await runTick(tick, at(5))
    expect(await stored()).toBeUndefined()
    await runTick(tick, at(60))
    expect((await stored()).workers?.at).toBe(at(60).toISOString())
  })

  it('does nothing without a token', async () => {
    expect(await syncCloudflare(monitorEnv(), at(0))).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('opens one alert when errors rise far above usual, and closes it once', async () => {
    account.hour = { requests: 1000, errors: 80 }
    await sync(0)
    // The week now holds the bad hour; the usual level of the open alert does not move.
    account.usual = { requests: 100_000, errors: 4000 }
    await sync(60)
    expect(await alerts('errors_up')).toMatchObject([
      { key: 'errors:catatkerja-api', app: 'catatkerja', closedAt: null },
    ])
    account.hour = { requests: 1000, errors: 4 }
    await sync(120)
    await sync(180)
    expect(await alerts('errors_up')).toMatchObject([{ closedAt: at(120) }])
  })

  it.each([
    ['too few requests', { requests: 90, errors: 40 }, used.usual],
    ['its own usual level', { requests: 1000, errors: 80 }, { requests: 1000, errors: 40 }],
    ['a tiny share', { requests: 1000, errors: 15 }, { requests: 1000, errors: 0 }],
  ])('stays silent for %s', async (_, hour, usual) => {
    account.hour = hour
    account.usual = usual
    await sync()
    expect(await alerts('errors_up')).toEqual([])
  })

  it('warns above 80%, closes below 75% and warns once per month', async () => {
    account.monthRequests = 8_000_000
    await sync(0)
    expect(await alerts('quota')).toEqual([])
    account.monthRequests = 8_400_000
    await sync(60)
    await sync(120)
    account.monthRequests = 7_800_000
    await sync(180)
    expect(await alerts('quota')).toMatchObject([
      { key: 'quota:requests', title: 'Permintaan Worker terpakai 84%', closedAt: null },
    ])
    account.monthRequests = 7_000_000
    await sync(240)
    account.monthRequests = 9_000_000
    await sync(300)
    expect(await alerts('quota')).toMatchObject([{ closedAt: at(240) }])
    // The next month is a new period.
    await sync(4 * 24 * 60)
    expect(await alerts('quota')).toHaveLength(2)
  })
})
