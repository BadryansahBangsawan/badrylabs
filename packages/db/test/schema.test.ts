import { applyD1Migrations, env } from 'cloudflare:test'
import { getAuthTables } from 'better-auth/db'
import { twoFactor } from 'better-auth/plugins'
import { getTableColumns, type Table } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { createDb, schema } from '../src'

const bindings = env as unknown as {
  DB: D1Database
  MIGRATIONS: Parameters<typeof applyD1Migrations>[1]
}
const db = () => createDb(bindings.DB)
const now = new Date('2026-12-29T12:00:00Z')

beforeAll(() => applyD1Migrations(bindings.DB, bindings.MIGRATIONS))

describe('the first migration', () => {
  it('has the columns Better Auth asks for', () => {
    const tables = getAuthTables({
      plugins: [twoFactor()],
      rateLimit: { storage: 'database' },
      emailAndPassword: { enabled: true },
    })
    for (const [model, table] of Object.entries(tables)) {
      const ours = getTableColumns((schema as unknown as Record<string, Table>)[model] as Table)
      expect(Object.keys(ours).sort(), model).toEqual(['id', ...Object.keys(table.fields)].sort())
    }
  })

  it.each([
    ['stories', "select * from stories where state = 'new' order by created_at desc"],
    ['health_checks', "select * from health_checks where app = 'x' order by checked_at desc"],
    ['health_checks', 'delete from health_checks where checked_at < 0'],
    ['daily_metrics', "select * from daily_metrics where app = 'x' and day >= '2026-12-01'"],
    ['events', 'select * from events where at >= 0 order by at'],
    ['events', "select * from events where app = 'x' and at >= 0"],
    ['alerts', 'select * from alerts order by opened_at desc'],
    ['audit_log', 'select * from audit_log order by at desc'],
    ['audit_log', "select * from audit_log where actor = 'owner' order by at desc"],
    ['site_versions', 'select * from site_versions order by published_at desc'],
    ['site_visits_daily', "select * from site_visits_daily where day >= '2026-12-01'"],
    ['apps', 'select * from apps order by sort_order'],
    ['play_reviews', "select * from play_reviews where app = 'x' order by at desc"],
    ['play_reviews', 'delete from play_reviews where at < 0'],
  ])('reads %s through an index: %s', async (_, query) => {
    const { results } = await bindings.DB.prepare(`explain query plan ${query}`).all<{
      detail: string
    }>()
    expect(results.map((row) => row.detail).join('; ')).toMatch(/USING (COVERING )?INDEX/)
  })

  it('keeps one story per idempotency key, also at the same time', async () => {
    const story = {
      text: 'Aplikasi stok buat toko.',
      name: 'Rina',
      contact: 'rina@contoh.id',
      locale: 'id' as const,
      idempotencyKey: 'key-00000001',
      requestHash: 'hash',
      createdAt: now,
    }
    await Promise.all(
      ['a', 'b'].map((id) =>
        db()
          .insert(schema.stories)
          .values({ ...story, id })
          .onConflictDoNothing(),
      ),
    )
    expect(await db().select().from(schema.stories)).toHaveLength(1)
  })

  it('allows one open alert per key, and a new one after it closed', async () => {
    const alert = { key: 'down:catatkerja', kind: 'server_down', title: 't', detail: 'd' }
    const open = (id: string) =>
      db()
        .insert(schema.alerts)
        .values({ ...alert, id, openedAt: now })
    await open('a')
    await expect(open('b')).rejects.toThrow()
    await db().update(schema.alerts).set({ closedAt: now })
    await expect(open('c')).resolves.toBeDefined()
  })

  it('drops the push token when its session ends', async () => {
    await db().insert(schema.user).values({ id: 'u', name: 'Owner', email: 'owner@contoh.id' })
    await db().insert(schema.session).values({ id: 's', token: 't', userId: 'u', expiresAt: now })
    await db()
      .insert(schema.devices)
      .values({ id: 'd', fcmToken: 'f', appVersion: '1', sessionId: 's', createdAt: now })
    await db().delete(schema.session)
    expect(await db().select().from(schema.devices)).toHaveLength(0)
  })
})

describe('reviews from Play', () => {
  const review = { app: 'catatkerja', reviewId: 'r1', stars: 5, text: 'Bagus', version: '0.3.0' }

  it('keeps one row per review of an app, and no name of the writer', async () => {
    await db()
      .insert(schema.playReviews)
      .values({ ...review, at: now })
    await expect(
      db()
        .insert(schema.playReviews)
        .values({ ...review, at: now }),
    ).rejects.toThrow()
    expect(Object.keys(getTableColumns(schema.playReviews)).join()).not.toMatch(/author|name/i)
  })
})
