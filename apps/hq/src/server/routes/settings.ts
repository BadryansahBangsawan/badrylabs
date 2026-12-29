import { type Settings, SettingsInput } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { telegram } from '../monitor/deliver'
import { readSettings } from '../monitor/settings'
import { invalid } from './reply'

const view = (env: Env, settings: SettingsInput): Settings => ({
  ...settings,
  telegramConnected: telegram(env).configured,
})

export const settingsRoutes = new Hono<{ Bindings: Env }>()
  .get('/settings', async (c) => c.json(view(c.env, await readSettings(createDb(c.env.DB)))))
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
    await db.batch([
      save('notifications', parsed.data.notifications),
      save('contacts', parsed.data.contacts),
      db.insert(schema.auditLog).values({
        id: crypto.randomUUID(),
        at: now,
        actor: 'owner',
        action: 'settings.save',
        result: 'ok',
      }),
    ])
    return c.json(view(c.env, parsed.data))
  })
