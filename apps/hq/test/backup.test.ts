import { env } from 'cloudflare:workers'
import { createDb, restoreStatements, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it } from 'vitest'
import { backUp, readBackup } from '../src/server/monitor/backup'
import { runTick } from '../src/server/monitor/jobs'
import { at, freshDatabase, monitorEnv, NOW } from './monitor-env'

beforeEach(freshDatabase)

const story = {
  id: 's1',
  text: "Toko Bu 'Ani'; drop table stories;\nbaris kedua",
  name: 'Ani',
  contact: 'ani@contoh.id',
  locale: 'id' as const,
  idempotencyKey: 'key-00000001',
  requestHash: 'h',
  createdAt: NOW,
}
const review = {
  app: 'catatkerja',
  reviewId: 'gp:1',
  stars: 2,
  text: "Absen 'gagal'",
  version: '0.3.0',
  at: NOW,
}
const keys = async () => (await env.BACKUPS.list({ prefix: 'backup/' })).objects.map((o) => o.key)

async function seed() {
  const db = createDb(env.DB)
  await db.insert(schema.user).values({ id: 'u', name: 'Owner', email: 'owner@contoh.id' })
  await db.insert(schema.session).values({ id: 'x', token: 't', userId: 'u', expiresAt: NOW })
  await db.insert(schema.account).values({ id: 'a', accountId: 'u', providerId: 'p', userId: 'u' })
  await db.insert(schema.stories).values(story)
  await db.insert(schema.playReviews).values(review)
  await db.insert(schema.visitSeen).values({ day: '2026-12-29', path: '/', hash: 'h' })
  await db.insert(schema.rateLimits).values({ key: 'visit:h', window: 1, count: 1 })
  const updatedAt = NOW
  await db.insert(schema.appErrors).values({
    key: 'k',
    app: 'web',
    side: 'browser',
    message: 'Error: x',
    script: '/a.js',
    line: 1,
    path: '/',
    version: '1',
    count: 1,
    firstAt: NOW,
    lastAt: NOW,
  })
  await db.insert(schema.settings).values([
    { key: 'visit_salt', value: { day: '2026-12-29', salt: 's' }, updatedAt },
    { key: 'contacts', value: {}, updatedAt },
  ])
}

describe('nightly backup', () => {
  it('can be restored into an empty database, without sessions or visitor hashes', async () => {
    await seed()
    await backUp(env, NOW)
    const backup = await readBackup(env, 'backup/2026-12-29.json.gz')
    await freshDatabase()
    for (const statement of restoreStatements(backup)) await env.DB.prepare(statement).run()
    const db = createDb(env.DB)
    expect(await db.select().from(schema.stories)).toMatchObject([story])
    expect(await db.select().from(schema.playReviews)).toEqual([review])
    expect(await db.select().from(schema.user)).toHaveLength(1)
    expect(await db.select().from(schema.account)).toHaveLength(1)
    expect(await db.select().from(schema.session)).toHaveLength(0)
    expect(await db.select().from(schema.visitSeen)).toHaveLength(0)
    expect(await db.select().from(schema.rateLimits)).toHaveLength(0)
    expect(await db.select().from(schema.appErrors)).toHaveLength(0)
    expect(await db.select().from(schema.settings)).toMatchObject([{ key: 'contacts' }])
  })

  it('keeps thirty days', async () => {
    await env.BACKUPS.put('backup/2026-11-29.json.gz', 'old')
    await env.BACKUPS.put('backup/2026-11-30.json.gz', 'thirtieth')
    await backUp(env, NOW)
    expect(await keys()).toEqual(['backup/2026-11-30.json.gz', 'backup/2026-12-29.json.gz'])
  })

  it('drops health checks older than ninety days', async () => {
    const db = createDb(env.DB)
    const check = { app: 'catatkerja', ok: true }
    await db.insert(schema.healthChecks).values([
      { ...check, checkedAt: at(-91 * 1440) },
      { ...check, checkedAt: at(-89 * 1440) },
    ])
    await backUp(env, NOW)
    expect(await db.select().from(schema.healthChecks)).toHaveLength(1)
  })

  it('runs once a night, from 01:00 WIB, and catches up after a missed hour', async () => {
    const tick = monitorEnv()
    await runTick(tick, new Date('2026-12-29T17:30:00Z'))
    expect(await keys()).toEqual([])
    await runTick(tick, new Date('2026-12-29T20:00:00Z'))
    await runTick(tick, new Date('2026-12-29T20:05:00Z'))
    expect(await keys()).toEqual(['backup/2026-12-30.json.gz'])
  })
})
