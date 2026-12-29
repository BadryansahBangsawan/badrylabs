import { type AppSlug, type Overview, OverviewEvent, OverviewQuery } from '@badrylabs/contract'
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, desc, eq, gte, inArray } from 'drizzle-orm'
import { Hono } from 'hono'
import { APPS, CHECKED, checkOf, eventLabel, latestCheck, openAlerts, releaseOf } from '../apps'
import type { GithubStats } from '../github'
import { appUse, type CloudflareUse } from '../monitor/cloudflare'
import { addDays, wibDay } from '../wib'
import { invalid } from './reply'

/** Everything the screen needs, sent to D1 as one batch. */
export function overviewQueries(db: Db, from: string, app?: AppSlug) {
  const { dailyMetrics: metrics, events, settings } = schema
  const since = new Date(`${from}T00:00:00+07:00`)
  return [
    db
      .select()
      .from(metrics)
      // All apps also with a filter: the screen lists each of them.
      .where(gte(metrics.day, from)),
    db
      .select()
      .from(events)
      .where(and(app ? eq(events.app, app) : undefined, gte(events.at, since)))
      .orderBy(desc(events.at))
      .limit(200),
    openAlerts(db),
    // What the hourly jobs last read from outside.
    db
      .select()
      .from(settings)
      .where(inArray(settings.key, ['cloudflare', 'github'])),
    latestCheck(db, CHECKED[0]),
    latestCheck(db, CHECKED[0], true),
    latestCheck(db, CHECKED[1]),
    latestCheck(db, CHECKED[1], true),
  ] as const
}

const sum = (values: (number | null)[]) =>
  values.some((value) => value !== null)
    ? values.reduce<number>((total, value) => total + (value ?? 0), 0)
    : null

type Stored = { key: string; value: unknown }[]
const settingOf = (stored: Stored, key: string) => stored.find((row) => row.key === key)?.value

/** The extra parts of `satu-app` that come from Cloudflare and GitHub. */
function outside(stored: Stored, app: AppSlug) {
  const github = settingOf(stored, 'github') as GithubStats | undefined
  const build = github?.builds?.[app as keyof NonNullable<GithubStats['builds']>]
  return {
    ...appUse(settingOf(stored, 'cloudflare') as CloudflareUse | undefined, app),
    builds: build ? [{ name: build.name, ok: build.ok, at: build.at, url: build.url }] : [],
  }
}

const sourcesOff = (env: Env): Overview['sourcesOff'] => [
  ...(env.CLOUDFLARE_ANALYTICS_TOKEN && env.CLOUDFLARE_ACCOUNT_ID ? [] : ['cloudflare' as const]),
  ...(env.GITHUB_TOKEN ? [] : ['github' as const]),
]

async function overview(db: Db, days: number, app: AppSlug | undefined, now: Date) {
  const today = wibDay(now)
  const first = addDays(today, 1 - days)
  // The change since last week needs eight days, also on a shorter line.
  const from = addDays(today, 1 - Math.max(days, 8))
  const [rows, events, open, stored, ...checks] = await db.batch(overviewQueries(db, from, app))

  const github = settingOf(stored, 'github') as GithubStats | undefined
  const values = new Map(rows.map((row) => [`${row.app} ${row.metric} ${row.day}`, row.value]))
  const lastDay = new Map<string, string>()
  for (const row of rows) {
    const key = `${row.app} ${row.metric}`
    if (row.day > (lastDay.get(key) ?? '')) lastDay.set(key, row.day)
  }
  const latest = (slug: string, metric: string, back = 0) => {
    const day = lastDay.get(`${slug} ${metric}`)
    return day ? (values.get(`${slug} ${metric} ${addDays(day, -back)}`) ?? null) : null
  }
  const calendar = Array.from({ length: days }, (_, i) => addDays(first, i))
  const chosen = APPS.map((entry) => entry.slug).filter((slug) => !app || slug === app)

  const active = sum(chosen.map((slug) => latest(slug, 'active_7d')))
  const reporting = chosen.filter((slug) => latest(slug, 'active_7d') !== null)
  const before = reporting.map((slug) => latest(slug, 'active_7d', 7))
  const delta =
    active === null || before.some((value) => value === null) ? null : active - (sum(before) ?? 0)

  return {
    generatedAt: now.toISOString(),
    days,
    app: app ?? null,
    headline: {
      activeThisWeek: active,
      deltaFromLastWeek: delta,
      accountsTotal: sum(chosen.map((slug) => latest(slug, 'accounts_total'))),
    },
    line: calendar.flatMap((date) => {
      const value = sum(chosen.map((slug) => values.get(`${slug} active_today ${date}`) ?? null))
      return value === null ? [] : [{ date, value }]
    }),
    events: events.reverse().flatMap((event) => {
      const date = wibDay(event.at)
      const parsed = OverviewEvent.safeParse({
        id: event.id,
        app: event.app,
        kind: event.kind,
        at: event.at.toISOString(),
        date,
        label: eventLabel(event.detail) ?? event.kind,
      })
      return parsed.success && date >= first ? [parsed.data] : []
    }),
    apps: APPS.map((entry) => {
      const { slug, name } = entry
      const index = (CHECKED as readonly string[]).indexOf(slug)
      const last = index < 0 ? undefined : checks[index * 2]?.[0]
      const lastOk = index < 0 ? undefined : checks[index * 2 + 1]?.[0]
      const bars = calendar.map((date) => values.get(`${slug} active_today ${date}`) ?? null)
      const down = open.find((alert) => alert.key === `down:${slug}`)
      return {
        ...checkOf(entry, open, last, github),
        name,
        version: lastOk?.version ?? releaseOf(github, slug)?.version ?? null,
        activeThisWeek: latest(slug, 'active_7d'),
        bars: bars.some((value) => value !== null) ? bars : [],
        crashRate: null,
        responseMs: last?.responseMs ?? null,
        rating: null,
        stars: latest(slug, 'stars'),
        downloads: latest(slug, 'downloads'),
        alertedAt: down?.alertedAt?.toISOString() ?? null,
      }
    }),
    detail: app
      ? {
          accountsTotal: latest(app, 'accounts_total'),
          newAccounts: latest(app, 'new_7d'),
          organizationsTotal: latest(app, 'organizations_total'),
          ...outside(stored, app),
          inPlay: false,
          installs: null,
          topCrashes: [],
          reviews: null,
        }
      : null,
    openAlerts: open.length,
  } satisfies Omit<Overview, 'sourcesOff'>
}

export const overviewRoutes = new Hono<{ Bindings: Env }>().get('/overview', async (c) => {
  const query = OverviewQuery.safeParse(c.req.query())
  if (!query.success) return invalid(c, query.error)
  const db = createDb(c.env.DB.withSession('first-unconstrained'))
  const body = await overview(db, query.data.days, query.data.app, new Date())
  return c.json({ ...body, sourcesOff: sourcesOff(c.env) } satisfies Overview)
})
