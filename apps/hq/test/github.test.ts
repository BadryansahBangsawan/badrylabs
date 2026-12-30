import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { SiteSnapshot, SNAPSHOT_KEY } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type GithubStats, syncGithub } from '../src/server/github'
import { runTick } from '../src/server/monitor/jobs'
import { publish, readSetting } from '../src/server/site'

const db = () => createDb(env.DB)
const withToken = { ...env, GITHUB_TOKEN: 'test-token' }
const now = Date.parse('2026-12-29T05:00:00Z')
const commit = (date: string) => ({ commit: { committer: { date } } })

const run = (conclusion: string, name: string, updated_at: string) => ({
  id: 41,
  name,
  status: 'completed',
  conclusion,
  updated_at,
  html_url: 'https://github.com/owner/repo/actions/runs/41',
})

const github = async (input: RequestInfo | URL) => {
  const url = new URL(String(input))
  if (url.pathname === '/user/repos') {
    return Response.json([
      { full_name: 'owner/rahasia-klien', pushed_at: '2026-12-29T01:00:00Z' },
      { full_name: 'owner/lama', pushed_at: '2025-01-01T00:00:00Z' },
    ])
  }
  if (url.pathname.startsWith('/repos/owner/rahasia-klien')) {
    // 18:00 UTC is already the next day in WIB.
    return Response.json([commit('2026-12-28T18:00:00Z'), commit('2026-12-27T03:00:00Z')])
  }
  if (url.pathname.endsWith('/releases')) {
    return Response.json([
      {
        tag_name: 'v0.22.5',
        draft: false,
        prerelease: false,
        published_at: '2026-12-20T00:00:00Z',
        assets: [
          { name: 'app.dmg', download_count: 40 },
          { name: 'latest.json', download_count: 2 },
        ],
      },
    ])
  }
  if (url.pathname.endsWith('/actions/runs')) {
    return Response.json({
      total_count: 2,
      workflow_runs: [
        run('skipped', 'PR title', '2026-12-29T02:00:00Z'),
        run('failure', 'Checks', '2026-12-28T09:00:00Z'),
      ],
    })
  }
  if (url.pathname.endsWith('/issues')) return Response.json([])
  if (url.pathname.endsWith('/traffic/popular/referrers')) return Response.json([])
  if (url.pathname.endsWith('/traffic/views')) return Response.json({ count: 0, views: [] })
  if (url.pathname.endsWith('/traffic/clones')) return Response.json({ count: 0, clones: [] })
  return Response.json({ stargazers_count: 7 })
}

/** `github`, with the answers of the paths that end like a key of `answers` replaced. */
const answering = (answers: Record<string, () => Response>) => async (input: RequestInfo | URL) => {
  const { pathname } = new URL(String(input))
  const found = Object.entries(answers).find(([end]) => pathname.endsWith(end))
  return found ? found[1]() : github(input)
}

const release = (tag: string, day: number, assets: [string, number][], draft = false) => ({
  tag_name: tag,
  draft,
  prerelease: false,
  published_at: draft ? null : `2026-12-${String(day).padStart(2, '0')}T00:00:00Z`,
  assets: assets.map(([name, download_count]) => ({ name, download_count })),
})
const issue = (login: string, comments: number, pull = false) => ({
  comments,
  user: { login },
  ...(pull && { pull_request: { url: 'https://api.github.com/x' } }),
})
const traffic = (name: 'views' | 'clones', days: [string, number][]) => () =>
  Response.json({
    count: days.reduce((sum, [, count]) => sum + count, 0),
    uniques: 1,
    [name]: days.map(([day, count]) => ({ timestamp: `${day}T00:00:00Z`, count, uniques: 1 })),
  })
const full = {
  '/releases': () =>
    Response.json([
      release('v9', 28, [['draft.dmg', 100]], true),
      release('v6', 26, [
        ['app.dmg', 30],
        ['app.dmg.sig', 4],
        ['latest.json', 2],
      ]),
      ...[5, 4, 3, 2, 1].map((n) => release(`v${n}`, 20 + n, [['app.dmg', n]])),
    ]),
  '/issues': () =>
    Response.json([
      issue('tamu', 0),
      issue('tamu', 3),
      issue('BadryansahBangsawan', 0),
      issue('tamu', 0, true),
    ]),
  '/traffic/popular/referrers': () =>
    Response.json(
      [1, 2, 3, 4, 5, 6].map((n) => ({ referrer: `situs${n}`, count: 10 - n, uniques: 1 })),
    ),
  '/traffic/views': traffic('views', [
    ['2026-12-27', 5],
    ['2026-12-28', 7],
  ]),
  '/traffic/clones': traffic('clones', [['2026-12-28', 3]]),
}
const repoDays = async () =>
  (await db().select().from(schema.dailyMetrics))
    .filter((row) => row.app === 'pairdraw' && row.metric.startsWith('repo_'))
    .map((row) => `${row.metric} ${row.day} ${row.value}`)
    .sort()

const stored = async () => (await readSetting(env, 'github')) as GithubStats

beforeAll(() => applyD1Migrations(env.DB, env.TEST_MIGRATIONS))
beforeEach(async () => {
  for (const table of [schema.settings, schema.events, schema.siteVersions, schema.dailyMetrics]) {
    await db().delete(table)
  }
  vi.spyOn(globalThis, 'fetch').mockImplementation(github)
})
afterEach(() => vi.restoreAllMocks())

describe('GitHub', () => {
  it('keeps changes per WIB day, stars, downloads and each release once', async () => {
    await syncGithub(withToken, now)
    await syncGithub(withToken, now)
    const { changes, repos } = await stored()
    expect(changes?.days).toHaveLength(30)
    expect(changes?.days.filter((d) => d.value > 0)).toEqual([
      { date: '2026-12-27', value: 1 },
      { date: '2026-12-29', value: 1 },
    ])
    expect(repos.pairdraw).toEqual({
      stars: 7,
      downloads: 42,
      release: { version: 'v0.22.5', at: '2026-12-20T00:00:00Z' },
      at: new Date(now).toISOString(),
    })
    // Two releases and one failed build per repository that has runs.
    expect((await db().select().from(schema.events)).map((e) => e.kind).sort()).toEqual([
      'build_failed',
      'build_failed',
      'build_failed',
      'build_failed',
      'release',
      'release',
    ])
  })

  it('never stores or logs the name of a private repository', async () => {
    const logs = vi.spyOn(console, 'error').mockImplementation(() => {})
    await syncGithub(withToken, now)
    vi.mocked(fetch).mockImplementation(async (input) =>
      String(input).includes('rahasia') ? new Response('', { status: 500 }) : github(input),
    )
    await syncGithub(withToken, now)
    const everything = JSON.stringify([
      await db().select().from(schema.settings),
      await db().select().from(schema.events),
      await db().select().from(schema.dailyMetrics),
      logs.mock.calls,
    ])
    expect(logs).toHaveBeenCalled()
    expect(everything).not.toContain('rahasia')
  })

  it('keeps the last completed build of each app, leaving skipped runs out', async () => {
    expect(await syncGithub(withToken, now)).toBe(true)
    const { builds } = await stored()
    expect(Object.keys(builds ?? {}).sort()).toEqual([
      'awet',
      'catatkerja',
      'catatsaldo',
      'pairdraw',
    ])
    expect(builds?.catatkerja).toEqual({
      name: 'Checks',
      ok: false,
      at: '2026-12-28T09:00:00Z',
      url: 'https://github.com/owner/repo/actions/runs/41',
      readAt: new Date(now).toISOString(),
    })
  })

  it('keeps the old value and its time when GitHub fails', async () => {
    await syncGithub(withToken, now)
    const good = await stored()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(fetch).mockResolvedValue(new Response('', { status: 502 }))
    expect(await syncGithub(withToken, now + 3_600_000)).toBe(false)
    expect(await stored()).toEqual(good)
  })

  it('brings the line on the published site up to date every hour', async () => {
    await publish(env)
    vi.useFakeTimers({ toFake: ['Date'], now })
    await runTick(withToken, new Date('2026-12-29T05:00:00Z'))
    vi.useRealTimers()
    const live = SiteSnapshot.parse(await env.SNAPSHOT.get(SNAPSHOT_KEY, 'json'))
    expect(live.changes.at(-1)).toEqual({ date: '2026-12-29', value: 1 })
  })

  it('reads versions, files, issues and traffic of a released app', async () => {
    vi.mocked(fetch).mockImplementation(answering(full))
    expect(await syncGithub(withToken, now)).toBe(true)
    expect((await stored()).details?.pairdraw).toEqual({
      versions: [
        { version: '6', downloads: 36 },
        { version: '5', downloads: 5 },
        { version: '4', downloads: 4 },
        { version: '3', downloads: 3 },
        { version: '2', downloads: 2 },
      ],
      files: [
        { name: 'app.dmg', count: 30 },
        { name: 'latest.json', count: 2 },
      ],
      issues: { open: 3, unanswered: 1, pulls: 1 },
      traffic: {
        views: 12,
        clones: 3,
        referrers: [1, 2, 3, 4, 5].map((n) => ({ name: `situs${n}`, count: 10 - n })),
      },
    })
    expect(await repoDays()).toEqual([
      'repo_clones 2026-12-28 3',
      'repo_views 2026-12-27 5',
      'repo_views 2026-12-28 7',
    ])

    // A later run corrects a day.
    vi.mocked(fetch).mockImplementation(
      answering({ ...full, '/traffic/views': traffic('views', [['2026-12-28', 9]]) }),
    )
    await syncGithub(withToken, now + 3_600_000)
    expect(await repoDays()).toContain('repo_views 2026-12-28 9')
    expect(await repoDays()).toHaveLength(3)
  })

  it('runs without the right to read traffic, and keeps what it had', async () => {
    const logs = vi.spyOn(console, 'error').mockImplementation(() => {})
    const refused = () => new Response('', { status: 403 })
    const noRight = {
      ...full,
      '/traffic/views': refused,
      '/traffic/clones': refused,
      '/traffic/popular/referrers': refused,
    }
    vi.mocked(fetch).mockImplementation(answering(noRight))
    expect(await syncGithub(withToken, now)).toBe(true)
    expect((await stored()).details?.pairdraw?.traffic).toBeUndefined()
    expect(logs).not.toHaveBeenCalled()

    vi.mocked(fetch).mockImplementation(answering(full))
    await syncGithub(withToken, now)
    vi.mocked(fetch).mockImplementation(answering(noRight))
    expect(await syncGithub(withToken, now)).toBe(true)
    expect((await stored()).details?.pairdraw?.traffic?.views).toBe(12)
  })

  it('keeps the last good value of the one part that fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(fetch).mockImplementation(answering(full))
    await syncGithub(withToken, now)
    vi.mocked(fetch).mockImplementation(
      answering({
        ...full,
        '/issues': () => new Response('', { status: 500 }),
        '/traffic/views': traffic('views', [['2026-12-28', 20]]),
      }),
    )
    expect(await syncGithub(withToken, now)).toBe(false)
    const read = (await stored()).details?.pairdraw
    expect(read?.issues).toEqual({ open: 3, unanswered: 1, pulls: 1 })
    expect(read?.traffic?.views).toBe(20)
  })
})
