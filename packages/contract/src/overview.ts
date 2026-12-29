import { z } from 'zod'
import { AppSlug, count, day, instant, named, ratio } from './common'
import { DayValue } from './site'

export const OverviewQuery = z.object({
  days: z.coerce.number().int().min(1).max(90).default(30),
  app: AppSlug.optional(),
})
export type OverviewQuery = z.infer<typeof OverviewQuery>

export const OverviewEvent = named(
  'OverviewEvent',
  z.object({
    id: z.string().min(1),
    app: AppSlug.nullable(),
    kind: z.enum(['release', 'down', 'up', 'build_failed', 'review']),
    at: instant,
    /** The WIB day the event is pinned to on the line. */
    date: day,
    label: z.string(),
  }),
)
export type OverviewEvent = z.infer<typeof OverviewEvent>

/**
 * One row of `aktivitas`. `null` means there is no such number for this app, never zero. The day of
 * a store number is left out without one, so an app built before it still reads the answer.
 */
export const OverviewApp = named(
  'OverviewApp',
  z.object({
    slug: AppSlug,
    name: z.string(),
    status: z.enum(['up', 'down', 'unknown', 'unreleased']),
    version: z.string().nullable(),
    activeThisWeek: count.nullable(),
    /** Active people per day, oldest first; `null` is a day without data. */
    bars: z.array(count.nullable()),
    /** Share of daily users who saw a crash, weighted over seven days (Play). */
    crashRate: ratio.nullable(),
    /** The day Google says `crashRate` runs to. */
    crashDate: day.optional(),
    responseMs: count.nullable(),
    /** Play rating. */
    rating: z.number().min(1).max(5).nullable(),
    ratingDate: day.optional(),
    stars: count.nullable(),
    downloads: count.nullable(),
    checkedAt: instant.nullable(),
    /** When Telegram took the message about the running outage; `null` while nothing is down or sent. */
    alertedAt: instant.nullable(),
  }),
)
export type OverviewApp = z.infer<typeof OverviewApp>

/** Whether an app runs, and when that was last looked at. */
export const AppCheck = named(
  'AppCheck',
  OverviewApp.pick({ slug: true, status: true, checkedAt: true }),
)
export type AppCheck = z.infer<typeof AppCheck>

/** The extra parts of `satu-app`. */
export const OverviewDetail = named(
  'OverviewDetail',
  z.object({
    accountsTotal: count.nullable(),
    newAccounts: count.nullable(),
    organizationsTotal: count.nullable(),
    serverErrorRate: ratio.nullable(),
    /** Whether the app is in Google Play; without it there are no store numbers. */
    inPlay: z.boolean().optional(),
    /** Devices that have the app installed. */
    installs: count.nullable(),
    installsDate: day.optional(),
    /** Share of daily users who saw an ANR, weighted over seven days. */
    anrRate: ratio.optional(),
    anrDate: day.optional(),
    builds: z.array(
      z.object({ name: z.string(), ok: z.boolean(), at: instant, url: z.url().nullable() }),
    ),
    topCrashes: z.array(
      z.object({
        title: z.string(),
        androidVersion: z.string(),
        appVersion: z.string(),
        people: count,
      }),
    ),
    /** `requests` is a count, `photos` and `database` are bytes. */
    quotas: z.array(
      z.object({
        key: z.enum(['requests', 'photos', 'database']),
        used: count,
        limit: count,
      }),
    ),
    reviews: z
      .object({
        average: z.number().min(1).max(5),
        count,
        items: z.array(
          z.object({
            stars: z.int().min(1).max(5),
            text: z.string(),
            date: day,
            version: z.string(),
          }),
        ),
      })
      .nullable(),
  }),
)
export type OverviewDetail = z.infer<typeof OverviewDetail>

/** One request per screen: `aktivitas`, or `satu-app` when `app` is set. */
export const Overview = named(
  'Overview',
  z.object({
    generatedAt: instant,
    days: z.int().min(1),
    app: AppSlug.nullable(),
    headline: z.object({
      activeThisWeek: count.nullable(),
      deltaFromLastWeek: z.int().nullable(),
      accountsTotal: count.nullable(),
    }),
    line: z.array(DayValue),
    events: z.array(OverviewEvent),
    apps: z.array(OverviewApp),
    /** `null` without the `app` filter. */
    detail: OverviewDetail.nullable(),
    openAlerts: count,
    /** Sources that have no key yet: their numbers stay empty. */
    sourcesOff: z.array(z.enum(['cloudflare', 'github', 'play'])),
  }),
)
export type Overview = z.infer<typeof Overview>
