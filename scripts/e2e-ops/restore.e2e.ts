/**
 * The restore rehearsal: hq's own nightly job exports a filled local database into local R2, and
 * the documented command fills an empty one from that file.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'
import { beforeAll, describe, expect, it } from 'vitest'
import { DATABASE } from '../../packages/db/src/database'
import { PORTS, prepareHq, ROOT, type Secrets, secret, startHq } from './stack'
import type { D1 } from './world'

/** What the export leaves out on purpose, see apps/hq/src/server/monitor/backup.ts. */
const SKIPPED = [
  'app_errors',
  'devices',
  'rate_limit',
  'rate_limits',
  'session',
  'verification',
  'visit_seen',
]
const AWKWARD = `Bu 'Ani'; DROP TABLE stories;\nbaris "kedua" -- bukan komentar; é 🙂 \\ %`

const DIR = mkdtempSync(join(process.env.E2E_DIR ?? '/nonexistent', 'restore-'))
const source = new Map<string, Record<string, unknown>[]>()
let file: Buffer
let tables: string[] = []

const tablesOf = async (db: D1) =>
  (
    await db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND name <> 'd1_migrations' ORDER BY name",
      )
      .all<{ name: string }>()
  ).results.map((row) => row.name)

/** Every row in one order, so that two databases can be compared. */
async function rowsOf(db: D1, table: string) {
  const where = table === 'settings' ? " WHERE key <> 'visit_salt'" : ''
  const { results } = await db.prepare(`SELECT * FROM "${table}"${where}`).all()
  return results.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
}

/** Rows of made-up values in every column; every third row leaves what may be empty empty. */
async function fill(db: D1, table: string, rows: number, userId: string) {
  const { results: columns } = await db
    .prepare('SELECT name, type, "notnull" AS required, pk FROM pragma_table_info(?)')
    .bind(table)
    .all<{ name: string; type: string; required: number; pk: number }>()
  const statements = Array.from({ length: rows }, (_, i) => {
    const values = columns.map(({ name, type, required, pk }) => {
      if (name === 'user_id') return userId
      if (name === 'session_id') return 'session-id-0'
      if (!required && !pk && i % 3 === 2) return null
      if (name === 'key' && table === 'settings') return `setting-${i}`
      // Moments of today, so that nothing is old enough to be thrown away.
      if (type.toLowerCase() === 'integer') return Date.now() - i * 1000
      if (type.toLowerCase() === 'real') return 0.1 + 0.2 + i
      return pk || name === 'key' || name.endsWith('_key')
        ? `${table}-${name}-${i}`
        : `${AWKWARD} ${i}`
    })
    const names = columns.map(({ name }) => `"${name}"`).join(', ')
    const marks = columns.map(() => '?').join(', ')
    return db.prepare(`INSERT INTO "${table}" (${names}) VALUES (${marks})`).bind(...values)
  })
  await db.batch(statements)
}

/** An empty database, or the one a restore just filled. */
async function open(state: string) {
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      port: PORTS.hq,
      modules: true,
      script: 'export default {}',
      d1Databases: { DB: DATABASE.id },
      resourcePersistencePath: join(state, 'v3'),
    }),
  )
  return { worker, db: (await worker.getD1Database('DB')) as D1 }
}

beforeAll(async () => {
  const secrets: Secrets = {
    catatkerja: secret(),
    catatsaldo: secret(),
    hqAuth: secret(),
    kerjaAuth: secret(),
    saldoAuth: secret(),
  }
  prepareHq(DIR, secrets)
  const hq = await startHq(DIR, secrets)
  const db = (await hq.getD1Database('DB')) as D1
  const owner = await db.prepare('SELECT id FROM "user"').first<{ id: string }>()
  tables = await tablesOf(db)
  // The owner's tables are filled by the project's own script; health checks need several chunks.
  // A device hangs on a session, which has to be there first.
  const order = ['session', ...tables.filter((table) => table !== 'session')]
  for (const table of order) {
    if (table === 'user') continue
    await fill(db, table, table === 'health_checks' ? 1500 : 4, owner?.id ?? '')
  }
  // 01:30 WIB or later of the current WIB day, at a minute without the hourly jobs.
  const wib = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
  const tick = await hq.getWorker()
  await tick.scheduled({ scheduledTime: new Date(`${wib}T05:30:00+07:00`) })
  const bucket = await hq.getR2Bucket('BACKUPS')
  const object = await bucket.get(`backup/${wib}.json.gz`)
  if (!object) throw new Error('the nightly job wrote no export')
  file = Buffer.from(await object.arrayBuffer())
  for (const table of tables) source.set(table, await rowsOf(db, table))
  await hq.dispose()
})

let attempt = 0
/** The documented command, on a new empty directory. */
function restore(contents: Buffer) {
  const at = join(DIR, `restore-${++attempt}`)
  const backup = `${at}.json.gz`
  writeFileSync(backup, contents)
  const command = ['scripts/restore.ts', backup, '--persist-to', at]
  const done = spawnSync('bun', command, { cwd: join(ROOT, 'packages/db'), encoding: 'utf8' })
  return { status: done.status, said: `${done.stdout}${done.stderr}`, state: at }
}

describe('restore rehearsal', () => {
  it('brings back every table, row for row, with its foreign keys intact', async () => {
    const done = restore(file)
    expect(done.status, done.said).toBe(0)
    const { worker, db } = await open(done.state)
    try {
      expect(await tablesOf(db)).toEqual(tables)
      for (const table of tables) {
        const restored = await rowsOf(db, table)
        if (SKIPPED.includes(table)) {
          expect(restored, table).toEqual([])
          continue
        }
        expect(source.get(table)?.length, `${table} was not filled`).toBeGreaterThan(0)
        expect(restored.length, table).toBe(source.get(table)?.length)
        expect(restored, table).toEqual(source.get(table))
      }
      expect((await db.prepare('PRAGMA foreign_key_check').all()).results).toEqual([])
    } finally {
      await worker.dispose()
    }
  })

  const gz = (value: unknown) => gzipSync(JSON.stringify(value))
  const createdAt = '2026-12-30T00:00:00.000Z'

  it.each([
    ['cut off in the middle', () => file.subarray(0, Math.floor(file.length / 2))],
    ['missing its last bytes', () => file.subarray(0, file.length - 4)],
    ['cut inside the JSON', () => gzipSync(gunzipSync(file).subarray(0, 500))],
    ['an empty file', () => Buffer.alloc(0)],
    ['without tables', () => gz({ createdAt, tables: [] })],
    ['without rows', () => gz({ createdAt, tables: [{ name: 'user', rows: [] }] })],
  ])('refuses an export that is %s', (_, contents) => {
    const done = restore(contents())
    expect(done.status, done.said).not.toBe(0)
    expect(done.said).toContain('Backup refused')
  })
})
