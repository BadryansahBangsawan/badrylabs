import { createDb, schema } from '@badrylabs/db'
import { eq } from 'drizzle-orm'

const KEY = 'heartbeat'

export async function beat(env: Env, now: Date) {
  const row = { key: KEY, value: true, updatedAt: now }
  await createDb(env.DB)
    .insert(schema.settings)
    .values(row)
    .onConflictDoUpdate({ target: schema.settings.key, set: { updatedAt: now } })
}

export async function lastBeat(env: Env): Promise<Date | null> {
  const [row] = await createDb(env.DB)
    .select({ at: schema.settings.updatedAt })
    .from(schema.settings)
    .where(eq(schema.settings.key, KEY))
  return row?.at ?? null
}
