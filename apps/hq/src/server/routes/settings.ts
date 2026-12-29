import { type Settings, SettingsInput } from '@badrylabs/contract'
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, count, eq, gt, sql } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import { APPS, CHECKED, checkOf, latestCheck, openAlerts } from '../apps'
import type { OwnerEnv } from '../auth/guard'
import { secondStepRow, securityStatus } from '../auth/security'
import type { GithubStats } from '../github'
import { telegram } from '../monitor/deliver'
import { settingRows, settingsOf } from '../monitor/settings'
import { invalid } from './reply'

/** Everything the screen needs, for one D1 batch. */
export function settingsQueries(db: Db, userId: string) {
  const { session } = schema
  return [
    settingRows(db, ['github']),
    openAlerts(db),
    secondStepRow(db, userId),
    db
      .select({ total: count() })
      .from(session)
      .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date()))),
    latestCheck(db, CHECKED[0]),
    latestCheck(db, CHECKED[1]),
  ] as const
}

type Answers<T> = { [K in keyof T]: Awaited<T[K]> }
type Rows = Answers<ReturnType<typeof settingsQueries>>

async function view(c: Context<OwnerEnv>, rows: Rows): Promise<Settings> {
  const [stored, open, [secondStep], [sessions], ...checks] = rows
  const github = stored.find((row) => row.key === 'github')?.value as GithubStats | undefined
  return {
    ...settingsOf(stored),
    telegramConnected: telegram(c.env).configured,
    apps: APPS.map((app) => {
      const index = (CHECKED as readonly string[]).indexOf(app.slug)
      return checkOf(app, open, checks[index]?.[0], github)
    }),
    security: { ...(await securityStatus(c, secondStep)), devices: sessions?.total ?? 0 },
    openAlerts: open.length,
  }
}

export const settingsRoutes = new Hono<OwnerEnv>()
  .get('/settings', async (c) => {
    const db = createDb(c.env.DB.withSession('first-unconstrained'))
    return c.json(await view(c, await db.batch(settingsQueries(db, c.get('owner').userId))))
  })
  .put('/settings', async (c) => {
    const parsed = SettingsInput.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) return invalid(c, parsed.error)
    const db = createDb(c.env.DB)
    const now = new Date()
    const save = (key: string, value: object) =>
      db
        .insert(schema.settings)
        .values({ key, value, updatedAt: now })
        .onConflictDoUpdate({
          target: schema.settings.key,
          set: { value: sql`excluded.value`, updatedAt: now },
        })
    const [, , , ...rows] = await db.batch([
      save('notifications', parsed.data.notifications),
      save('contacts', parsed.data.contacts),
      db.insert(schema.auditLog).values({
        id: crypto.randomUUID(),
        at: now,
        actor: 'owner',
        action: 'settings.save',
        result: 'ok',
      }),
      ...settingsQueries(db, c.get('owner').userId),
    ])
    return c.json(await view(c, rows))
  })
