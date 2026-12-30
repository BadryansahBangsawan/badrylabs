import { env } from 'cloudflare:workers'
import { ApiError, AppDetails } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { detailSamples } from '../../../packages/contract/src/samples-details'
import { LIMITS } from '../src/server/control/read'
import type { GithubStats } from '../src/server/github'
import { writeSetting } from '../src/server/site'
import { addDays } from '../src/server/wib'
import { freshDatabase, monitorEnv, type Reply, stubApp } from './monitor-env'
import { ownerApi } from './owner'

const db = () => createDb(env.DB)
const TODAY = '2026-12-29'
let call: Awaited<ReturnType<typeof ownerApi>>
const real = { ...LIMITS }
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T05:00:00Z`) })
  await freshDatabase()
  call = await ownerApi()
  LIMITS.readMs = 40
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  Object.assign(LIMITS, real)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const sections = detailSamples.catatkerja.sections ?? []
const answer: Reply = () => Response.json({ generatedAt: `${TODAY}T05:00:00Z`, sections })

const ask = async (slug: string, reply: Reply = answer, extra: Partial<Env> = {}) => {
  const app = stubApp(reply)
  const response = await call(`/api/v1/apps/${slug}/details`, {}, monitorEnv(app, extra))
  const body = await response.json()
  return { app, response, body }
}
const details = async (slug: string, reply?: Reply, extra?: Partial<Env>) => {
  const asked = await ask(slug, reply, extra)
  expect(asked.response.status).toBe(200)
  expect(asked.response.headers.get('cache-control')).toBe('no-store')
  return { ...asked, body: AppDetails.parse(asked.body) }
}

const visits = (
  rows: [day: string, path: string, app: string, visitors: number, clicks: number][],
) =>
  db()
    .insert(schema.siteVisitsDaily)
    .values(
      rows.map(([day, path, app, visitors, clicks]) => ({ day, path, app, visitors, clicks })),
    )

const github: GithubStats = {
  repos: {
    pairdraw: { stars: 5, downloads: 130, release: null, at: `${TODAY}T04:00:00Z` },
  },
  details: {
    pairdraw: {
      versions: [{ version: '0.22.5', downloads: 12 }],
      files: [{ name: 'Pairdraw.dmg', count: 12 }],
      issues: { open: 2, unanswered: 1, pulls: 0 },
    },
  },
}
/** The running total of downloads as it was `back` days ago. */
const totals = (values: [back: number, value: number][]) =>
  db()
    .insert(schema.dailyMetrics)
    .values(
      values.map(([back, value]) => ({
        app: 'pairdraw',
        day: addDays(TODAY, -back),
        metric: 'downloads',
        value,
      })),
    )

describe('GET /api/v1/apps/{slug}/details', () => {
  it('takes the sections from a connected app', async () => {
    const { app, body } = await details('catatkerja')
    expect(body).toMatchObject({ slug: 'catatkerja', sections, silent: false, repo: null })
    expect(app.requests.map((r) => r.url)).toEqual(['https://ops/api/ops/v1/details?'])

    const saldo = stubApp(answer)
    const read = await details('catatsaldo', undefined, {
      CATATSALDO: saldo as unknown as Env['CATATSALDO'],
      CATATSALDO_OPS_SECRET: 'test-ops-secret',
    })
    expect(read.body.sections).toEqual(sections)
    expect(saldo.requests).toHaveLength(1)
  })

  it('answers with the rest when the app is silent', async () => {
    await visits([[TODAY, '/catatkerja', '', 3, 0]])
    const hangs = () => new Promise<Response>(() => {})
    for (const reply of [hangs, () => new Response('', { status: 500 })]) {
      const { app, body } = await details('catatkerja', reply)
      expect(body).toMatchObject({ sections: null, silent: true, site: { opened: 3 } })
      expect(app.requests).toHaveLength(2)
    }
    const wrong = await details('catatkerja', () => Response.json({ sections: 'x' }))
    expect(wrong.body).toMatchObject({ sections: null, silent: true })
  })

  it('does not call an app silent that was never asked', async () => {
    for (const slug of ['catatsaldo', 'catatberkas', 'pairdraw', 'awet']) {
      const { app, body } = await details(slug)
      expect(body).toMatchObject({ sections: null, silent: false, repo: null })
      expect(app.requests).toHaveLength(0)
    }
    const unknown = await ask('lain')
    expect(unknown.response.status).toBe(404)
    expect(ApiError.parse(unknown.body).error.code).toBe('not_found')
  })

  it('shows what was last read from GitHub, without asking GitHub', async () => {
    await writeSetting(env, 'github', github)
    const outside = vi.spyOn(globalThis, 'fetch')
    const { body } = await details('pairdraw')
    expect(outside).not.toHaveBeenCalled()
    expect(body.repo).toEqual({
      url: 'https://github.com/BadryansahBangsawan/pairdraw',
      readAt: `${TODAY}T04:00:00Z`,
      downloadsThisWeek: null,
      downloadsDelta: null,
      downloadsPerDay: [],
      downloadsTotal: 130,
      stars: 5,
      versions: github.details?.pairdraw?.versions,
      files: github.details?.pairdraw?.files,
      views: null,
      clones: null,
      referrers: [],
      issues: { open: 2, unanswered: 1, pulls: 0 },
    })
  })

  it('counts new downloads only between two days it has, and never below zero', async () => {
    await writeSetting(env, 'github', github)
    // 6 days ago is missing, and between 3 and 2 days ago the total went down.
    await totals([
      [30, 10],
      [29, 14],
      [14, 60],
      [8, 70],
      [7, 80],
      [5, 90],
      [3, 110],
      [2, 100],
      [1, 120],
      [0, 130],
    ])
    const repo = (await details('pairdraw')).body.repo
    expect(repo?.downloadsPerDay).toHaveLength(30)
    const day = (back: number) => repo?.downloadsPerDay.at(-1 - back)
    expect(day(29)).toEqual({ date: '2026-11-30', value: 4 })
    expect([day(7), day(6), day(5), day(2), day(1), day(0)].map((d) => d?.value)).toEqual([
      10,
      null,
      null,
      0,
      20,
      10,
    ])
    expect(repo).toMatchObject({ downloadsThisWeek: 50, downloadsDelta: 30 })
  })

  it('leaves the repository out while the stored read lacks the new parts', async () => {
    await writeSetting(env, 'github', { repos: github.repos })
    expect((await details('pairdraw')).body.repo).toBeNull()
  })

  it('counts who opened the page of the app and who pressed its links', async () => {
    await visits([
      [TODAY, '/pairdraw', '', 4, 0],
      [addDays(TODAY, -29), '/en/pairdraw', '', 2, 0],
      [addDays(TODAY, -30), '/pairdraw', '', 100, 0],
      [TODAY, '/awet', '', 50, 0],
      [TODAY, '*', '', 60, 0],
      [TODAY, '/', 'pairdraw', 0, 3],
      [TODAY, '/pairdraw', 'pairdraw', 0, 2],
      [TODAY, '/pairdraw#repo', 'pairdraw', 0, 5],
      [TODAY, '/', 'awet', 0, 9],
    ])
    expect((await details('pairdraw')).body.site).toEqual({
      opened: 6,
      pressed: 5,
      pressedRepo: 5,
    })
    expect((await details('catatberkas')).body.site).toEqual({
      opened: 0,
      pressed: 0,
      pressedRepo: 0,
    })
  })
})
