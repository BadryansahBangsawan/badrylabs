/**
 * What the site and the dashboard show from GitHub. Private repositories only add to the daily
 * totals, except the build of an app: its link holds the name, so it is answered to the owner only
 * and is never logged, published or sent in a message.
 */
import type { AppSlug, DayValue } from '@badrylabs/contract'
import { z } from 'zod'
import { readSetting, writeSetting } from './site'
import { lastDays, wibDay } from './wib'

/** The apps whose releases and stars are public on GitHub. */
export const APP_REPOS = {
  pairdraw: 'BadryansahBangsawan/pairdraw',
  awet: 'BadryansahBangsawan/Awet',
} as const satisfies Partial<Record<AppSlug, string>>

/** Where each app is built. CatatBerkas has no repository on GitHub yet. */
const BUILD_REPOS = {
  catatkerja: 'BadryansahBangsawan/CatatKerja',
  catatsaldo: 'BadryansahBangsawan/CatatSaldo',
  ...APP_REPOS,
} as const satisfies Partial<Record<AppSlug, string>>

const DAYS = 30
const PAGE = 100
const MAX_PAGES = 10

const Repositories = z.array(z.object({ full_name: z.string(), pushed_at: z.string().nullable() }))
const Commits = z.array(
  z.object({ commit: z.object({ committer: z.object({ date: z.string() }) }) }),
)
const Repository = z.object({ stargazers_count: z.int() })
const Releases = z.array(
  z.object({
    tag_name: z.string(),
    draft: z.boolean(),
    prerelease: z.boolean(),
    published_at: z.string().nullable(),
    assets: z.array(z.object({ download_count: z.int() })),
  }),
)

// https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-repository
const Runs = z.object({
  workflow_runs: z.array(
    z.object({
      id: z.int(),
      name: z.string(),
      conclusion: z.string().nullable(),
      updated_at: z.string(),
      html_url: z.url(),
    }),
  ),
})
/** A run that built nothing says nothing about the app. */
const NOT_A_BUILD = new Set(['skipped', 'cancelled', 'neutral', 'action_required', 'stale'])

export interface Build {
  name: string
  ok: boolean
  at: string
  url: string
  readAt: string
}
export interface AppStats {
  stars: number
  downloads: number
  release: { version: string; at: string } | null
  at: string
}
export interface GithubStats {
  /** Each part keeps its last good value and the time it was read. */
  changes?: { days: DayValue[]; at: string }
  repos: Partial<Record<keyof typeof APP_REPOS, AppStats>>
  builds?: Partial<Record<keyof typeof BUILD_REPOS, Build>>
}

async function get(env: Env, path: string): Promise<unknown> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      'user-agent': 'badrylabs-hq',
      'x-github-api-version': '2022-11-28',
    },
    signal: AbortSignal.timeout(10_000),
  })
  // An empty repository has no commits to list.
  if (response.status === 409) return []
  // The path stays out of the message: it can name a private repository.
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
  return response.json()
}

async function pages<T>(
  env: Env,
  path: string,
  schema: z.ZodType<T[]>,
  more: (all: T[]) => boolean,
) {
  const all: T[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = schema.parse(await get(env, `${path}&per_page=${PAGE}&page=${page}`))
    all.push(...batch)
    if (batch.length < PAGE || !more(batch)) break
  }
  return all
}

/** Commits per WIB day on the default branch of every repository the owner has. */
async function changesPerDay(env: Env, now: number): Promise<DayValue[]> {
  const days = lastDays(DAYS, now)
  const since = new Date(`${days[0]}T00:00:00+07:00`)
  const recent = (pushed: string | null) => pushed !== null && new Date(pushed) >= since
  const repositories = await pages(
    env,
    '/user/repos?affiliation=owner&sort=pushed',
    Repositories,
    (batch) => recent(batch.at(-1)?.pushed_at ?? null),
  )
  const counts = new Map<string, number>(days.map((day) => [day, 0]))
  for (const repository of repositories.filter((r) => recent(r.pushed_at))) {
    const commits = await pages(
      env,
      `/repos/${repository.full_name}/commits?since=${since.toISOString()}`,
      Commits,
      () => true,
    )
    for (const { commit } of commits) {
      const day = wibDay(new Date(commit.committer.date))
      const count = counts.get(day)
      if (count !== undefined) counts.set(day, count + 1)
    }
  }
  return days.map((date) => ({ date, value: counts.get(date) ?? 0 }))
}

async function appStats(env: Env, repository: string, at: string): Promise<AppStats> {
  const [info, releases] = await Promise.all([
    get(env, `/repos/${repository}`),
    pages(env, `/repos/${repository}/releases?`, Releases, () => true),
  ])
  const latest = releases.find((r) => !r.draft && !r.prerelease && r.published_at)
  return {
    stars: Repository.parse(info).stargazers_count,
    downloads: releases
      .flatMap((r) => r.assets)
      .reduce((sum, asset) => sum + asset.download_count, 0),
    release: latest?.published_at ? { version: latest.tag_name, at: latest.published_at } : null,
    at,
  }
}

/** Today's numbers for the dashboard, and a release as an event the first time it is seen. */
async function record(env: Env, app: string, stats: AppStats, day: string) {
  const metric = env.DB.prepare(
    `insert into daily_metrics (app, day, metric, value) values (?, ?, ?, ?)
     on conflict (app, day, metric) do update set value = excluded.value`,
  )
  await env.DB.batch([
    metric.bind(app, day, 'stars', stats.stars),
    metric.bind(app, day, 'downloads', stats.downloads),
    ...(stats.release
      ? [
          env.DB.prepare(
            `insert or ignore into events (id, kind, app, at, detail, dedup_key)
             values (?, 'release', ?, ?, ?, ?)`,
          ).bind(
            crypto.randomUUID(),
            app,
            Date.parse(stats.release.at),
            JSON.stringify({ version: stats.release.version }),
            `release:${app}:${stats.release.version}`,
          ),
        ]
      : []),
  ])
}

/** The last completed run that built something, and an event the first time a failed one is seen. */
async function lastBuild(env: Env, app: string, repository: string, readAt: string) {
  // A repository without commits answers 409, which `get` turns into an empty list.
  const answer = await get(
    env,
    `/repos/${repository}/actions/runs?status=completed&exclude_pull_requests=true&per_page=20`,
  )
  const run = Runs.parse(answer).workflow_runs.find(
    (each) => each.conclusion && !NOT_A_BUILD.has(each.conclusion),
  )
  if (!run) return undefined
  const ok = run.conclusion === 'success'
  if (!ok) {
    await env.DB.prepare(
      `insert or ignore into events (id, kind, app, at, detail, dedup_key)
       values (?, 'build_failed', ?, ?, ?, ?)`,
    )
      .bind(
        crypto.randomUUID(),
        app,
        Date.parse(run.updated_at),
        JSON.stringify({ label: 'Build gagal' }),
        `build:${app}:${run.id}`,
      )
      .run()
  }
  return { name: run.name, ok, at: run.updated_at, url: run.html_url, readAt }
}

/** `undefined` without a token, `false` when a part could not be read. */
export async function syncGithub(env: Env, now = Date.now()): Promise<boolean | undefined> {
  if (!env.GITHUB_TOKEN) return undefined
  const at = new Date(now).toISOString()
  const before = (await readSetting(env, 'github')) as GithubStats | undefined
  const stats: GithubStats = {
    ...before,
    repos: { ...before?.repos },
    builds: { ...before?.builds },
  }
  let ok = true
  const failed = (part: string) => (error: unknown) => {
    ok = false
    console.error(
      JSON.stringify({ message: 'github_failed', part, error: (error as Error).message }),
    )
  }

  await changesPerDay(env, now)
    .then((days) => {
      stats.changes = { days, at }
    })
    .catch(failed('changes'))
  for (const [app, repository] of Object.entries(APP_REPOS)) {
    await appStats(env, repository, at)
      .then(async (read) => {
        stats.repos[app as keyof typeof APP_REPOS] = read
        await record(env, app, read, wibDay(now))
      })
      .catch(failed(app))
  }
  for (const [app, repository] of Object.entries(BUILD_REPOS)) {
    await lastBuild(env, app, repository, at)
      .then((build) => {
        if (build && stats.builds) stats.builds[app as keyof typeof BUILD_REPOS] = build
      })
      .catch(failed(`build ${app}`))
  }
  await writeSetting(env, 'github', stats)
  return ok
}
