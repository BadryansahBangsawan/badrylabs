/**
 * How hq tells visitors apart without keeping who they are: a salt that lives one WIB day, and
 * hashes made with it. The night job removes both.
 */
import { createDb, schema } from '@badrylabs/db'
import { eq } from 'drizzle-orm'
import { sha256 } from './http'
import { wibDay } from './time'

export async function dailySalt(env: Env, now = Date.now()): Promise<string> {
  const day = wibDay(now)
  const fresh = JSON.stringify({ day, salt: crypto.randomUUID() })
  // Keeps today's salt when another request made it first.
  await env.DB.prepare(
    `insert into settings (key, value, updated_at) values ('visit_salt', ?1, ?2)
     on conflict (key) do update set value = ?1, updated_at = ?2
     where json_extract(value, '$.day') <> ?3`,
  )
    .bind(fresh, now, day)
    .run()
  const [row] = await createDb(env.DB)
    .select({ value: schema.settings.value })
    .from(schema.settings)
    .where(eq(schema.settings.key, 'visit_salt'))
  return (row as { value: { salt: string } }).value.salt
}

export async function visitorHash(env: Env, ...parts: string[]): Promise<string> {
  return sha256([await dailySalt(env), ...parts].join('\n'))
}

/** Counts this call and says whether the caller is still within `limit` per `windowMs`. */
export async function withinLimit(env: Env, key: string, limit: number, windowMs: number) {
  const row = await env.DB.prepare(
    `insert into rate_limits (key, "window", count) values (?, ?, 1)
     on conflict (key, "window") do update set count = count + 1 returning count`,
  )
    .bind(key, Math.floor(Date.now() / windowMs))
    .first<{ count: number }>()
  return (row?.count ?? 1) <= limit
}
