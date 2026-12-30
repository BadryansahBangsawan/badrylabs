import {
  Contacts,
  DayValue,
  firstSite,
  SiteApp,
  type SiteDraft,
  SiteSnapshot,
  SNAPSHOT_KEY,
} from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { asc, desc, eq, notInArray, sql } from 'drizzle-orm'
import { z } from 'zod'
import { readSettings } from './monitor/settings'

const { apps, settings, siteVersions } = schema

/** What one publication holds. The changes line is not part of it: it follows GitHub. */
const Content = z.object({ apps: z.array(SiteApp), contacts: Contacts })
type Content = z.infer<typeof Content>

export async function readSetting(env: Env, key: string): Promise<unknown> {
  const [row] = await createDb(env.DB)
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, key))
  return row?.value
}

export async function writeSetting(env: Env, key: string, value: unknown) {
  const updatedAt = new Date()
  await createDb(env.DB)
    .insert(settings)
    .values({ key, value, updatedAt })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt } })
}

export async function readDraft(env: Env): Promise<SiteDraft> {
  const rows = await createDb(env.DB).select().from(apps).orderBy(asc(apps.sortOrder))
  if (rows.length === 0) return { apps: firstSite.apps }
  return {
    apps: rows.map((row) =>
      SiteApp.parse({
        slug: row.slug,
        order: row.sortOrder,
        status: row.visibility,
        title: { id: row.titleId, en: row.titleEn },
        button: { id: row.buttonId, en: row.buttonEn },
        link: row.link,
      }),
    ),
  }
}

/** The draft is the whole list: what it does not name is removed. */
export async function saveDraft(env: Env, draft: SiteDraft) {
  const db = createDb(env.DB)
  const updatedAt = new Date()
  const remove = db.delete(apps).where(
    notInArray(
      apps.slug,
      draft.apps.map((app) => app.slug),
    ),
  )
  const upserts = draft.apps.map((app) => {
    // `opsBinding` is left alone: it is not part of the draft.
    const values = {
      sortOrder: app.order,
      visibility: app.status,
      titleId: app.title.id,
      titleEn: app.title.en,
      buttonId: app.button.id,
      buttonEn: app.button.en,
      link: app.link,
      updatedAt,
    }
    return db
      .insert(apps)
      .values({ slug: app.slug, ...values })
      .onConflictDoUpdate({ target: apps.slug, set: values })
  })
  await db.batch([remove, ...upserts])
}

const readContacts = async (env: Env) => (await readSettings(createDb(env.DB))).contacts

async function changesLine(env: Env): Promise<DayValue[]> {
  const stored = await readSetting(env, 'github')
  const line = z.object({ changes: z.object({ days: z.array(DayValue) }) }).safeParse(stored)
  return line.data?.changes.days ?? []
}

const latestVersions = (env: Env) =>
  createDb(env.DB).select().from(siteVersions).orderBy(desc(siteVersions.version)).limit(2)

/** The published snapshot as web should see it now, and the version a revert goes back to. */
export async function published(env: Env) {
  const [current, previous] = await latestVersions(env)
  const snapshot: SiteSnapshot | null = current
    ? SiteSnapshot.parse({
        ...Content.parse(current.snapshot),
        version: current.version,
        publishedAt: current.publishedAt.toISOString(),
        changes: await changesLine(env),
      })
    : null
  return { snapshot, previous }
}

/**
 * Copies the latest version from D1 to KV. D1 is the truth: whoever calls this last writes the
 * newest version, and the hourly job repairs a copy that failed.
 */
export async function copyToKv(env: Env): Promise<SiteSnapshot | null> {
  const { snapshot } = await published(env)
  if (snapshot) await env.SNAPSHOT.put(SNAPSHOT_KEY, JSON.stringify(snapshot))
  return snapshot
}

/**
 * Adds a version unless the latest one already holds this content, in one statement, so a
 * double tap makes one version.
 */
async function addVersion(env: Env, content: Content) {
  const json = JSON.stringify(Content.parse(content))
  await createDb(env.DB).run(sql`insert into site_versions (snapshot, published_at)
    select ${json}, ${Date.now()}
    where (select snapshot from site_versions order by version desc limit 1) is not ${json}`)
  return copyToKv(env)
}

/** Puts the draft on the site. */
export async function publish(env: Env) {
  const [{ apps }, contacts] = await Promise.all([readDraft(env), readContacts(env)])
  return addVersion(env, { apps, contacts })
}

/** Publishes the previous content again as a new version, so versions only ever go up. */
export async function revert(env: Env) {
  const [, previous] = await latestVersions(env)
  return previous ? addVersion(env, Content.parse(previous.snapshot)) : null
}

export async function hasChanges(env: Env, draft: SiteDraft) {
  const [current] = await latestVersions(env)
  if (!current) return true
  const contacts = await readContacts(env)
  const now = Content.safeParse({ apps: draft.apps, contacts })
  return JSON.stringify(now.data) !== JSON.stringify(Content.parse(current.snapshot))
}
