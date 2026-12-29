import type { AppCheck, AppSlug } from '@badrylabs/contract'
import { type Db, schema } from '@badrylabs/db'
import { and, desc, eq, isNull } from 'drizzle-orm'
import type { GithubStats } from './github'

const { alerts, healthChecks: checks } = schema

/**
 * Every app of badry.labs, in the order of the screen. `play` is the application id of an app that
 * is in Google Play; without it an app has no store numbers.
 */
export const APPS = [
  { slug: 'catatkerja', name: 'CatatKerja', unchecked: 'unknown', play: 'id.catatkerja.app' },
  { slug: 'catatsaldo', name: 'CatatSaldo', unchecked: 'unknown', play: 'id.catatsaldo.app' },
  { slug: 'pairdraw', name: 'Pairdraw', unchecked: 'unknown' },
  { slug: 'awet', name: 'Awet', unchecked: 'unreleased' },
  { slug: 'catatberkas', name: 'CatatBerkas', unchecked: 'unreleased' },
] as const

/** Those with an ops API, which the five-minute check asks. */
export const CHECKED = ['catatkerja', 'catatsaldo'] as const

export const latestCheck = (db: Db, slug: (typeof CHECKED)[number], onlyOk = false) =>
  db
    .select()
    .from(checks)
    .where(and(eq(checks.app, slug), onlyOk ? eq(checks.ok, true) : undefined))
    .orderBy(desc(checks.checkedAt))
    .limit(1)

/** What is open now. A single failed check opens nothing, so this and not the check says "down". */
export const openAlerts = (db: Db) =>
  db
    .select({ key: alerts.key, alertedAt: alerts.alertedAt })
    .from(alerts)
    .where(isNull(alerts.closedAt))

/** The latest public release of an app without a server of its own. */
export function releaseOf(github: GithubStats | undefined, slug: AppSlug) {
  const stats = github?.repos?.[slug as keyof GithubStats['repos']]
  return stats?.release
    ? { version: stats.release.version.replace(/^v/, ''), readAt: stats.at }
    : null
}

/** For an app without a server, being released and read from GitHub counts as running. */
export function checkOf(
  { slug, unchecked }: (typeof APPS)[number],
  open: { key: string }[],
  last: { checkedAt: Date } | undefined,
  github: GithubStats | undefined,
): AppCheck {
  const release = releaseOf(github, slug)
  const down = open.some((alert) => alert.key === `down:${slug}`)
  return {
    slug,
    status: down ? 'down' : last || release ? 'up' : unchecked,
    checkedAt: last?.checkedAt.toISOString() ?? release?.readAt ?? null,
  }
}

/** The words of an event. GitHub's releases are stored with their version only. */
export function eventLabel(detail: unknown): string | null {
  const { label, version } = (detail ?? {}) as { label?: string; version?: string }
  return label ?? (version ? `Rilis ${version.replace(/^v/, '')}` : null)
}
