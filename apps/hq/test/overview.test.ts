import { env } from 'cloudflare:workers'
import { ApiError, Overview } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { overviewQueries } from '../src/server/routes/overview'
import { at, freshDatabase, NOW } from './monitor-env'
import { ownerApi } from './owner'

let call: Awaited<ReturnType<typeof ownerApi>>

beforeEach(async () => {
  await freshDatabase()
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  call = await ownerApi()
})

const get = (query = '') => call(`/api/v1/overview${query}`)
const read = async (query = '') => Overview.parse(await (await get(query)).json())

async function seed() {
  const db = createDb(env.DB)
  const metric = (app: string, day: string, name: string, value: number) => ({
    app,
    day,
    metric: name,
    value,
  })
  await db
    .insert(schema.dailyMetrics)
    .values([
      metric('catatkerja', '2026-12-22', 'active_7d', 30),
      metric('catatkerja', '2026-12-29', 'active_7d', 41),
      metric('catatkerja', '2026-12-29', 'active_today', 30),
      metric('catatkerja', '2026-12-29', 'accounts_total', 59),
      metric('catatkerja', '2026-12-29', 'new_7d', 6),
      metric('catatsaldo', '2026-12-29', 'active_today', 1),
    ])
  await db.insert(schema.healthChecks).values([
    { app: 'catatkerja', checkedAt: at(-10), ok: true, responseMs: 100, version: '0.3.0' },
    { app: 'catatkerja', checkedAt: at(-5), ok: false, responseMs: 5000 },
  ])
  await db.insert(schema.events).values({
    id: 'e1',
    kind: 'down',
    app: 'catatkerja',
    at: new Date('2026-12-28T20:00:00Z'),
    detail: { label: 'Server mati' },
  })
  await db.insert(schema.alerts).values({
    id: 'a1',
    key: 'down:catatkerja',
    kind: 'server_down',
    app: 'catatkerja',
    title: 't',
    detail: 'd',
    openedAt: at(-5),
  })
}

describe('GET /api/v1/overview', () => {
  it('answers a whole screen from one request', async () => {
    await seed()
    const body = await read()
    expect(body.headline).toEqual({
      activeThisWeek: 41,
      deltaFromLastWeek: 11,
      accountsTotal: 59,
    })
    expect(body.line).toEqual(
      [
        { date: '2026-12-22', value: 0 },
        { date: '2026-12-29', value: 31 },
      ].filter((point) => point.value > 0),
    )
    expect(body.events).toMatchObject([{ kind: 'down', date: '2026-12-29', label: 'Server mati' }])
    expect(body.openAlerts).toBe(1)
    expect(body.detail).toBeNull()
    const kerja = body.apps.find((app) => app.slug === 'catatkerja')
    expect(kerja).toMatchObject({
      status: 'down',
      version: '0.3.0',
      responseMs: 5000,
      activeThisWeek: 41,
      checkedAt: at(-5).toISOString(),
    })
    expect(kerja?.bars).toHaveLength(30)
    expect(kerja?.bars.slice(-2)).toEqual([null, 30])
    expect(body.apps.map((app) => app.slug)).toHaveLength(5)
  })

  it('narrows the line and events to one app and adds its detail', async () => {
    await seed()
    const body = await read('?app=catatsaldo&days=7')
    expect(body.line).toEqual([{ date: '2026-12-29', value: 1 }])
    expect(body.events).toEqual([])
    expect(body.detail).toMatchObject({ accountsTotal: null, builds: [] })
  })

  it('shows no number as null, never as zero, on the first day', async () => {
    const body = await read()
    expect(body.headline).toEqual({
      activeThisWeek: null,
      deltaFromLastWeek: null,
      accountsTotal: null,
    })
    expect(body.line).toEqual([])
    expect(body.apps.find((app) => app.slug === 'catatkerja')).toMatchObject({
      status: 'unknown',
      bars: [],
    })
  })

  it('refuses a range it cannot show', async () => {
    const response = await get('?days=400')
    expect(response.status).toBe(400)
    expect(ApiError.parse(await response.json()).error.field).toBe('days')
  })

  it.each([undefined, 'catatkerja' as const])('reads through indexes (app: %s)', async (app) => {
    for (const query of overviewQueries(createDb(env.DB), '2026-11-30', app)) {
      const { sql, params } = query.toSQL()
      const { results } = await env.DB.prepare(`explain query plan ${sql}`)
        .bind(...params)
        .all<{ detail: string }>()
      const plan = results.map((row) => row.detail).join('; ')
      expect(plan, sql).toMatch(/USING (COVERING )?INDEX/)
      expect(plan, sql).not.toMatch(/SCAN \w+(?! USING)$/)
    }
  })

  it('answers errors, limits and the last build of an app', async () => {
    await seed()
    const used = { requests: 1000, errors: 2 }
    const setting = (key: string, value: object) => ({ key, value, updatedAt: NOW })
    await createDb(env.DB)
      .insert(schema.settings)
      .values([
        setting('cloudflare', {
          workers: {
            day: { 'catatkerja-api': used, 'catatsaldo-api': { requests: 5, errors: 5 } },
            month: { 'catatkerja-api': { requests: 400_000, errors: 9 } },
          },
          d1: { bytes: { '13257602-996e-48d1-bde4-702a66607dd6': 12_000_000 } },
          r2: { bytes: { 'catatkerja-media': 8_400_000_000, 'catatsaldo-backup': 5 } },
        }),
        setting('github', {
          repos: {},
          builds: {
            catatkerja: {
              name: 'Checks',
              ok: false,
              at: '2026-12-28T09:00:00Z',
              url: 'https://github.com/owner/repo/actions/runs/1',
              readAt: NOW.toISOString(),
            },
          },
        }),
      ])
    const body = await read('?app=catatkerja')
    expect(body.detail).toMatchObject({
      serverErrorRate: 0.002,
      quotas: [
        { key: 'requests', used: 400_000, limit: 10_000_000 },
        { key: 'photos', used: 8_400_000_000, limit: 10_000_000_000 },
        { key: 'database', used: 12_000_000, limit: 5_000_000_000 },
      ],
      builds: [
        {
          name: 'Checks',
          ok: false,
          at: '2026-12-28T09:00:00Z',
          url: 'https://github.com/owner/repo/actions/runs/1',
        },
      ],
    })
    // An app without anything at Cloudflare or GitHub has no numbers, not zeroes.
    expect((await read('?app=catatberkas')).detail).toMatchObject({
      serverErrorRate: null,
      quotas: [],
      builds: [],
    })
  })

  it('says when Telegram took the message of a running outage', async () => {
    await seed()
    const kerja = async () => (await read()).apps.find((app) => app.slug === 'catatkerja')
    expect((await kerja())?.alertedAt).toBeNull()
    await createDb(env.DB)
      .update(schema.alerts)
      .set({ alertedAt: at(-4) })
    expect((await kerja())?.alertedAt).toBe(at(-4).toISOString())
  })

  it('names the sources that have no key', async () => {
    expect((await read()).sourcesOff).toEqual(['cloudflare', 'github', 'play'])
  })

  it('shows what Play knows with the day it runs to, however old', async () => {
    const db = createDb(env.DB)
    const row = (day: string, metric: string, value: number) => ({
      app: 'catatkerja',
      day,
      metric,
      value,
    })
    await db.insert(schema.dailyMetrics).values([
      row('2026-12-20', 'crash_rate', 0.02),
      row('2026-12-27', 'crash_rate', 0.004),
      row('2026-12-27', 'anr_rate', 0.001),
      // Older than the line of seven days.
      row('2026-12-02', 'installs', 142),
      row('2026-12-24', 'rating', 4.6),
    ])
    const crash = { title: 'Gagal', androidVersion: '9', appVersion: 'build 1016', people: 5 }
    await db.insert(schema.settings).values({
      key: 'play',
      value: { crashes: { catatkerja: [crash] } },
      updatedAt: NOW,
    })
    const review = (reviewId: string, stars: number, day: string) => ({
      app: 'catatkerja',
      reviewId,
      stars,
      text: `ulasan ${reviewId}`,
      version: '0.3.0',
      at: new Date(`${day}T20:00:00Z`),
    })
    await db
      .insert(schema.playReviews)
      .values(
        ['01', '02', '03', '04', '05', '06']
          .map((n) => review(n, 4, `2026-12-${n}`))
          .concat(review('07', 1, '2026-12-28')),
      )

    const body = await read('?app=catatkerja&days=7')
    expect(body.apps.find((app) => app.slug === 'catatkerja')).toMatchObject({
      crashRate: 0.004,
      crashDate: '2026-12-27',
      rating: 4.6,
      ratingDate: '2026-12-24',
    })
    expect(body.detail).toMatchObject({
      inPlay: true,
      installs: 142,
      installsDate: '2026-12-02',
      anrRate: 0.001,
      anrDate: '2026-12-27',
      topCrashes: [crash],
      reviews: { average: 25 / 7, count: 7 },
    })
    expect(body.detail?.reviews?.items).toHaveLength(5)
    expect(body.detail?.reviews?.items[0]).toEqual({
      stars: 1,
      text: 'ulasan 07',
      // Written at 03:00 the next day in WIB.
      date: '2026-12-29',
      version: '0.3.0',
    })
  })

  it('leaves the store empty without data and tells an app outside Play apart', async () => {
    const body = await read('?app=pairdraw')
    expect(body.sourcesOff).toContain('play')
    expect(body.detail).toMatchObject({
      inPlay: false,
      installs: null,
      topCrashes: [],
      reviews: null,
    })
    expect(body.detail).not.toHaveProperty('installsDate')
    expect((await read('?app=catatsaldo')).detail).toMatchObject({ inPlay: true, installs: null })
  })
})
