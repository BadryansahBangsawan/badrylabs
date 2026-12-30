/** The parts of `satu-app` that take a second read: the app itself, or GitHub, and the site. */
import { type AppDetails, type AppSlug, OpsDetails, type RepoDetails } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { and, eq, gte, sql } from 'drizzle-orm'
import { readOps } from './control/read'
import { APP_REPOS, type GithubStats } from './github'
import { targets } from './monitor/targets'
import { addDays, lastDays, wibDay } from './wib'

const DAYS = 30

const releasedOnGithub = (slug: AppSlug): slug is keyof typeof APP_REPOS => slug in APP_REPOS

/** An app without a server, or not connected yet, is not asked and so is not silent. */
async function fromApp(env: Env, slug: AppSlug) {
  const target = targets(env).find((found) => found.slug === slug)
  if (!target) return { sections: null, silent: false }
  const read = await readOps(target, 'details', {}, OpsDetails)
  return { sections: read?.sections ?? null, silent: read === null }
}

/** `totals` holds the running total of downloads per WIB day; a day can be missing. */
function newDownloads(totals: Map<string, number>, from: string, to: string) {
  const before = totals.get(from)
  const after = totals.get(to)
  // A removed file lowers the total: that is no download taken back.
  return before === undefined || after === undefined ? null : Math.max(0, after - before)
}

function repoOf(
  slug: keyof typeof APP_REPOS,
  github: GithubStats | undefined,
  totals: Map<string, number>,
  now: number,
): RepoDetails | null {
  const stats = github?.repos?.[slug]
  const read = github?.details?.[slug]
  // Settings stored before these parts were read: nothing to show until the next run.
  if (!stats || !read?.versions || !read.files || !read.issues) return null

  const today = wibDay(now)
  const perDay = lastDays(DAYS, now).map((date) => ({
    date,
    value: newDownloads(totals, addDays(date, -1), date),
  }))
  const thisWeek = newDownloads(totals, addDays(today, -7), today)
  const weekBefore = newDownloads(totals, addDays(today, -14), addDays(today, -7))
  return {
    url: `https://github.com/${APP_REPOS[slug]}`,
    readAt: stats.at,
    downloadsThisWeek: thisWeek,
    downloadsDelta: thisWeek === null || weekBefore === null ? null : thisWeek - weekBefore,
    downloadsPerDay: perDay.some((day) => day.value !== null) ? perDay : [],
    downloadsTotal: stats.downloads,
    stars: stats.stars,
    versions: read.versions,
    files: read.files,
    views: read.traffic?.views ?? null,
    clones: read.traffic?.clones ?? null,
    referrers: read.traffic?.referrers ?? [],
    issues: read.issues,
  }
}

/** One batch for the database: what GitHub was last read as, and the site's counters. */
async function stored(env: Env, slug: AppSlug, now: number) {
  const { dailyMetrics: metrics, settings, siteVisitsDaily: visits } = schema
  const db = createDb(env.DB.withSession('first-unconstrained'))
  const days = lastDays(DAYS, now)
  const since = days[0] as string
  const pages = [`/${slug}`, `/en/${slug}`]
  // A click on the link to the code is stored under `<path>#repo`, see record-visit.ts.
  const repoLink = sql`${visits.path} like '%#repo'`
  const [[github], downloads, [site]] = await db.batch([
    db.select({ value: settings.value }).from(settings).where(eq(settings.key, 'github')),
    db
      .select({ day: metrics.day, value: metrics.value })
      .from(metrics)
      // One day more than shown: each day is the difference to the one before.
      .where(
        and(
          eq(metrics.app, slug),
          eq(metrics.metric, 'downloads'),
          gte(metrics.day, addDays(since, -1)),
        ),
      ),
    db
      .select({
        opened: sql<number>`coalesce(sum(case when ${visits.path} in ${pages} then ${visits.visitors} end), 0)`,
        pressed: sql<number>`coalesce(sum(case when ${visits.app} = ${slug} and not ${repoLink} then ${visits.clicks} end), 0)`,
        pressedRepo: sql<number>`coalesce(sum(case when ${visits.app} = ${slug} and ${repoLink} then ${visits.clicks} end), 0)`,
      })
      .from(visits)
      .where(gte(visits.day, since)),
  ])
  const totals = new Map(downloads.map((row) => [row.day, row.value]))
  return {
    repo: releasedOnGithub(slug)
      ? repoOf(slug, github?.value as GithubStats | undefined, totals, now)
      : null,
    site: site as AppDetails['site'],
  }
}

export async function appDetails(env: Env, slug: AppSlug, now = Date.now()): Promise<AppDetails> {
  const [app, rest] = await Promise.all([fromApp(env, slug), stored(env, slug, now)])
  return { slug, generatedAt: new Date(now).toISOString(), ...app, ...rest }
}
