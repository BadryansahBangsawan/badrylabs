import { type Backup, createDb, schema } from '@badrylabs/db'
import { lt } from 'drizzle-orm'
import { addDays, wibClock, wibDay } from '../wib'

const KEEP_DAYS = 30
const KEEP_CHECKS_DAYS = 90

/**
 * Left out on purpose. A restore must not bring back a signed-out session (and the push token that
 * hangs on it), a one-time code, or the visitor hashes that are meant to be gone by morning. The
 * limits hold such hashes too, and the salt in `settings` would undo them. Error reports are not
 * worth keeping: a restored hq collects them again, and they are meant to be gone in 30 days.
 */
const SKIPPED = [
  'd1_migrations',
  'app_errors',
  'session',
  'devices',
  'verification',
  'rate_limit',
  'rate_limits',
  'visit_seen',
]

const keyOf = (day: string) => `backup/${day}.json.gz`

async function exportTables(env: Env): Promise<Backup['tables']> {
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
  ).all<{ name: string }>()
  // The other tables that reference another one point at `user`, so it goes first.
  const names = results
    .map((row) => row.name)
    .filter((name) => !SKIPPED.includes(name))
    .sort((a, b) => Number(b === 'user') - Number(a === 'user') || a.localeCompare(b))
  // One batch is one transaction: all tables are from the same moment.
  const rows = await env.DB.batch<Record<string, unknown>>(
    names.map((name) =>
      env.DB.prepare(
        `SELECT * FROM "${name}"${name === 'settings' ? " WHERE key <> 'visit_salt'" : ''}`,
      ),
    ),
  )
  return names.map((name, i) => ({ name, rows: rows[i]?.results ?? [] }))
}

export async function backUp(env: Env, now: Date) {
  const day = wibDay(now)
  const backup: Backup = { createdAt: now.toISOString(), tables: await exportTables(env) }
  const zipped = new Response(JSON.stringify(backup)).body?.pipeThrough(
    new CompressionStream('gzip'),
  )
  await env.BACKUPS.put(keyOf(day), await new Response(zipped).arrayBuffer())

  const oldest = keyOf(addDays(day, 1 - KEEP_DAYS))
  const { objects } = await env.BACKUPS.list({ prefix: 'backup/' })
  const expired = objects.map((object) => object.key).filter((key) => key < oldest)
  if (expired.length > 0) await env.BACKUPS.delete(expired)

  // Keeps the table, and so the export, small: 576 rows come in every day.
  await createDb(env.DB)
    .delete(schema.healthChecks)
    .where(
      lt(schema.healthChecks.checkedAt, new Date(now.getTime() - KEEP_CHECKS_DAYS * 86_400_000)),
    )
}

export async function readBackup(env: Env, key: string): Promise<Backup> {
  const object = await env.BACKUPS.get(key)
  if (!object) throw new Error(`No backup at ${key}`)
  return new Response(object.body.pipeThrough(new DecompressionStream('gzip'))).json()
}

/** From 01:00 WIB, whenever today's export is still missing; `true` when it made one. */
export async function backUpIfDue(env: Env, now: Date) {
  if (wibClock(now) < '01:00') return
  if (await env.BACKUPS.head(keyOf(wibDay(now)))) return
  await backUp(env, now)
  return true
}
