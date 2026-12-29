import { z } from 'zod'
import { AppSlug, count, day, instant, named } from './common'

export const DayValue = named('DayValue', z.object({ date: day, value: count }))
export type DayValue = z.infer<typeof DayValue>

const text = z.object({ id: z.string().min(1).max(120), en: z.string().min(1).max(120) })

export const SiteApp = named(
  'SiteApp',
  z.object({
    slug: AppSlug,
    order: z.int().min(0),
    status: z.enum(['shown', 'soon', 'building', 'hidden']),
    title: text,
    button: text,
    link: z.url({ protocol: /^https$/ }).nullable(),
  }),
)
export type SiteApp = z.infer<typeof SiteApp>

export const Contacts = named(
  'Contacts',
  z.object({
    /** Handle without the `@`. */
    instagram: z.string().regex(/^[A-Za-z0-9._]{1,30}$/),
    /** Digits with the country code, as `wa.me` takes it. */
    whatsapp: z.string().regex(/^[1-9][0-9]{7,14}$/),
  }),
)
export type Contacts = z.infer<typeof Contacts>

/** What `apps/web` reads from KV. */
export const SiteSnapshot = named(
  'SiteSnapshot',
  z.object({
    version: z.int().min(1),
    publishedAt: instant,
    apps: z.array(SiteApp),
    contacts: Contacts,
    /** GitHub changes per day, the line on the site. */
    changes: z.array(DayValue),
  }),
)
export type SiteSnapshot = z.infer<typeof SiteSnapshot>

export const SiteDraft = named('SiteDraft', z.object({ apps: z.array(SiteApp) }))
export type SiteDraft = z.infer<typeof SiteDraft>

/** Everything the `situs` screen shows except the stories. */
export const Site = named(
  'Site',
  z.object({
    draft: SiteDraft,
    published: SiteSnapshot.nullable(),
    /** The version a revert goes back to. */
    previousVersion: z.int().min(1).nullable(),
    hasChanges: z.boolean(),
    openAlerts: count,
    visits: z.object({
      thisWeek: count,
      deltaFromLastWeek: z.int(),
      line: z.array(DayValue),
      markers: z.array(z.object({ date: day, source: z.union([AppSlug, z.literal('instagram')]) })),
      clicks: z.array(z.object({ app: AppSlug, count })),
    }),
  }),
)
export type Site = z.infer<typeof Site>

/** KV key under which hq publishes the `SiteSnapshot` and web reads it. */
export const SNAPSHOT_KEY = 'site:snapshot'

/** The public pages; English is the same under `/en`. Visits to any other path are not counted. */
export const SITE_PATHS = [
  '/',
  '/catatkerja',
  '/catatsaldo',
  '/catatberkas',
  '/pairdraw',
  '/awet',
  '/ngobrol',
  '/privasi',
] as const
