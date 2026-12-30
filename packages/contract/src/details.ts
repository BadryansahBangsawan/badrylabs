import { z } from 'zod'
import { AppSlug, count, instant, named } from './common'
import { OpsSection } from './ops'

const namedCount = z.object({ name: z.string().min(1), count })

/** What GitHub tells about an app that is released there. */
export const RepoDetails = named(
  'RepoDetails',
  z.object({
    url: z.url(),
    readAt: instant,
    /** Downloads of the last seven days and what the week before had; `null` until both are known. */
    downloadsThisWeek: count.nullable(),
    downloadsDelta: z.int().nullable(),
    /** New downloads per WIB day of the last 30, oldest first; `null` is a day without data. */
    downloadsPerDay: z.array(z.object({ date: z.iso.date(), value: count.nullable() })).max(30),
    downloadsTotal: count,
    stars: count,
    /** Newest first, at most five. */
    versions: z.array(z.object({ version: z.string().min(1), downloads: count })).max(5),
    /** The files of the newest release. */
    files: z.array(namedCount),
    /** Visits and clones of the last 14 days; `null` without the right to read them. */
    views: count.nullable(),
    clones: count.nullable(),
    referrers: z.array(namedCount).max(5),
    issues: z.object({ open: count, unanswered: count, pulls: count }),
  }),
)
export type RepoDetails = z.infer<typeof RepoDetails>

/** The parts of `satu-app` that take a second read: the app itself, or GitHub, and the site. */
export const AppDetails = named(
  'AppDetails',
  z.object({
    slug: AppSlug,
    generatedAt: instant,
    /** From the app. `null`: it has no server, is not connected or did not answer (see `silent`). */
    sections: z.array(OpsSection).nullable(),
    /** The app has a server that gave no answer now. */
    silent: z.boolean(),
    repo: RepoDetails.nullable(),
    /** On badrylabs.com in the last 30 days: who opened its page, who pressed its links. */
    site: z.object({ opened: count, pressed: count, pressedRepo: count }),
  }),
)
export type AppDetails = z.infer<typeof AppDetails>
