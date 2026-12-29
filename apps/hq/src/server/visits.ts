import type { AppSlug, Site } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { and, gte, inArray, sql } from 'drizzle-orm'
import { lastDays, wibDay } from './time'

const { events, siteVisitsDaily } = schema

/** `path` of the rows that count each visitor once a day, whatever pages they read. */
export const WHOLE_SITE = '*'

export async function visitSummary(env: Env, now = Date.now()): Promise<Site['visits']> {
  const db = createDb(env.DB)
  const days = lastDays(30, now)
  const week = new Set(days.slice(-7))
  const before = new Set(days.slice(-14, -7))
  const since = days[0] as string
  const [rows, releases] = await db.batch([
    db
      .select({
        day: siteVisitsDaily.day,
        path: siteVisitsDaily.path,
        app: siteVisitsDaily.app,
        visitors: sql<number>`sum(${siteVisitsDaily.visitors})`,
        clicks: sql<number>`sum(${siteVisitsDaily.clicks})`,
      })
      .from(siteVisitsDaily)
      .where(gte(siteVisitsDaily.day, since))
      .groupBy(siteVisitsDaily.day, siteVisitsDaily.path, siteVisitsDaily.app),
    db
      .select({ at: events.at, app: events.app })
      .from(events)
      .where(
        and(gte(events.at, new Date(`${since}T00:00:00+07:00`)), inArray(events.kind, ['release'])),
      ),
  ])
  const perDay = new Map<string, number>()
  const clicks = new Map<string, number>()
  for (const row of rows) {
    if (row.path === WHOLE_SITE) perDay.set(row.day, row.visitors)
    if (row.app && week.has(row.day)) clicks.set(row.app, (clicks.get(row.app) ?? 0) + row.clicks)
  }
  const total = (set: Set<string>) => [...set].reduce((sum, d) => sum + (perDay.get(d) ?? 0), 0)
  return {
    thisWeek: total(week),
    deltaFromLastWeek: total(week) - total(before),
    line: days.map((date) => ({ date, value: perDay.get(date) ?? 0 })),
    markers: releases.flatMap((r) =>
      r.app ? [{ date: wibDay(r.at), source: r.app as AppSlug }] : [],
    ),
    clicks: [...clicks].map(([app, count]) => ({ app: app as AppSlug, count })),
  }
}
