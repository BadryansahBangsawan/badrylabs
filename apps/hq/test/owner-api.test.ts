import { env } from 'cloudflare:workers'
import { Alerts, ApiError, HistoryPage, Overview, Settings } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { createDb, schema } from '@badrylabs/db'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { historyQueries } from '../src/server/routes/history'
import { settingsQueries } from '../src/server/routes/settings'
import { at, freshDatabase, NOW } from './monitor-env'
import { ownerApi } from './owner'

let call: Awaited<ReturnType<typeof ownerApi>>
beforeEach(async () => {
  await freshDatabase()
  call = await ownerApi()
})

afterEach(() => {
  vi.useRealTimers()
})

const get = async (path: string, bindings: Env = env) =>
  (await call(`/api/v1${path}`, {}, bindings)).json()
const put = (body: unknown) =>
  call('/api/v1/settings', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
const { notifications, contacts } = samples.saveSettings.normal
const input = { notifications, contacts }

async function plansOf(queries: readonly { toSQL(): { sql: string; params: unknown[] } }[]) {
  const plans: [sql: string, plan: string][] = []
  for (const query of queries) {
    const { sql, params } = query.toSQL()
    const { results } = await env.DB.prepare(`explain query plan ${sql}`)
      .bind(...params)
      .all<{ detail: string }>()
    plans.push([sql, results.map((row) => row.detail).join('; ')])
  }
  return plans
}

const openAlert = (id: string, key: string) => ({
  id,
  key,
  kind: 'server_down',
  app: 'catatkerja',
  title: 't',
  detail: 'd',
  openedAt: at(-5),
})

describe('GET /api/v1/alerts', () => {
  it('lists open and closed alerts, newest first', async () => {
    const alert = { kind: 'server_down', app: 'catatkerja', detail: 'd' }
    await createDb(env.DB)
      .insert(schema.alerts)
      .values([
        { ...alert, id: 'old', key: 'a', title: 'Mati', openedAt: at(-60), closedAt: at(-54) },
        { ...alert, id: 'new', key: 'b', title: 'Mati lagi', openedAt: at(-5) },
      ])
    const body = Alerts.parse(await get('/alerts'))
    expect(body.open).toMatchObject([{ id: 'new', level: 'danger', closedAt: null }])
    expect(body.closed).toMatchObject([
      { id: 'old', level: 'info', title: 'Server hidup lagi', detail: 'Mati 6 menit' },
    ])
  })
})

describe('settings', () => {
  it('starts with defaults and says whether Telegram is set up', async () => {
    const body = Settings.parse(await get('/settings', { ...env, TELEGRAM_BOT_TOKEN: undefined }))
    expect(body.telegramConnected).toBe(false)
    expect(body.notifications.serverDown).toBe(true)
    const connected = { ...env, TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: '1' }
    expect(Settings.parse(await get('/settings', connected)).telegramConnected).toBe(true)
  })

  it('answers the apps, the account and the open alerts with it', async () => {
    const db = createDb(env.DB)
    await db.insert(schema.healthChecks).values([
      { app: 'catatkerja', checkedAt: at(-10), ok: true },
      { app: 'catatkerja', checkedAt: at(-5), ok: false },
      { app: 'catatsaldo', checkedAt: at(-4), ok: true },
    ])
    await db.insert(schema.alerts).values(openAlert('a1', 'down:catatkerja'))
    const stats = { stars: 5, downloads: 9, at: at(-30).toISOString() }
    const release = { version: 'v0.22.5', at: at(-9000).toISOString() }
    await db.insert(schema.settings).values({
      key: 'github',
      value: { repos: { pairdraw: { ...stats, release }, awet: { ...stats, release: null } } },
      updatedAt: NOW,
    })
    const body = Settings.parse(await get('/settings'))
    expect(body.apps).toEqual([
      { slug: 'catatkerja', status: 'down', checkedAt: at(-5).toISOString() },
      { slug: 'catatsaldo', status: 'up', checkedAt: at(-4).toISOString() },
      { slug: 'pairdraw', status: 'up', checkedAt: at(-30).toISOString() },
      { slug: 'awet', status: 'unreleased', checkedAt: null },
      { slug: 'catatberkas', status: 'unreleased', checkedAt: null },
    ])
    expect(body.security).toEqual({ totpEnabled: true, recoveryCodesLeft: 10, devices: 1 })
    expect(body.openAlerts).toBe(1)
    // The overview says the same about each app.
    const { apps } = Overview.parse(await get('/overview'))
    expect(apps.map(({ slug, status, checkedAt }) => ({ slug, status, checkedAt }))).toEqual(
      body.apps,
    )
    expect(apps.find((app) => app.slug === 'pairdraw')?.version).toBe('0.22.5')
  })

  it('does not count a session that is over', async () => {
    const db = createDb(env.DB)
    const [mine] = await db.select().from(schema.session)
    if (!mine) throw new Error('no session')
    await db.insert(schema.session).values([
      { ...mine, id: 'over', token: 'over', expiresAt: new Date(Date.now() - 1000) },
      { ...mine, id: 'phone', token: 'phone' },
    ])
    expect(Settings.parse(await get('/settings')).security.devices).toBe(2)
  })

  it('reads through indexes', async () => {
    for (const [sql, plan] of await plansOf(settingsQueries(createDb(env.DB), 'x'))) {
      expect(plan, sql).toMatch(/USING (COVERING )?INDEX/)
    }
  })

  it('saves them and writes the change to the history', async () => {
    const response = await put(input)
    expect(response.status).toBe(200)
    expect(Settings.parse(await response.json())).toMatchObject(input)
    expect(Settings.parse(await get('/settings'))).toMatchObject(input)
    expect(HistoryPage.parse(await get('/history')).items).toMatchObject([
      { source: 'audit', actor: 'owner', action: 'settings.save', result: 'ok' },
    ])
  })

  it('refuses a bad number and keeps what was there', async () => {
    const response = await put({ ...input, contacts: { instagram: 'x', whatsapp: '0812' } })
    expect(response.status).toBe(400)
    expect(ApiError.parse(await response.json()).error.field).toBe('contacts.whatsapp')
    expect(HistoryPage.parse(await get('/history')).total).toBe(0)
  })
})

describe('GET /api/v1/history', () => {
  const seed = async () => {
    const db = createDb(env.DB)
    const audit = { actor: 'owner' as const, action: 'settings.save', result: 'ok' as const }
    await db.insert(schema.auditLog).values([
      { ...audit, id: 'a1', at: at(-30) },
      { ...audit, id: 'a2', at: at(-10), app: 'catatkerja' },
    ])
    await db.insert(schema.events).values([
      { id: 'e1', kind: 'down', app: 'catatkerja', at: at(-20), detail: { label: 'Server mati' } },
      { id: 'e2', kind: 'release', app: 'pairdraw', at: at(-5) },
    ])
  }
  const ids = async (query: string) =>
    HistoryPage.parse(await get(`/history${query}`)).items.map((item) => item.id)

  it('merges both logs by time, in pages', async () => {
    await seed()
    expect(await ids('?pageSize=3')).toEqual(['e2', 'a2', 'e1'])
    expect(await ids('?pageSize=3&page=2')).toEqual(['a1'])
    expect(HistoryPage.parse(await get('/history?pageSize=3')).total).toBe(4)
  })

  it('counts the running month in WIB, under the same filters, and what is open', async () => {
    // 1 January 00.30 in Jakarta, still December in UTC.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T17:30:00Z') })
    const db = createDb(env.DB)
    const audit = { actor: 'owner' as const, action: 'settings.save', result: 'ok' as const }
    await db.insert(schema.auditLog).values([
      { ...audit, id: 'before', at: new Date('2026-12-31T16:59:59Z') },
      { ...audit, id: 'first', at: new Date('2026-12-31T17:00:00Z') },
    ])
    await db
      .insert(schema.events)
      .values({ id: 'e1', kind: 'down', app: 'catatkerja', at: new Date('2026-12-31T17:10:00Z') })
    await db.insert(schema.alerts).values(openAlert('a1', 'down:catatkerja'))
    const read = async (query = '') => HistoryPage.parse(await get(`/history${query}`))
    expect(await read()).toMatchObject({ total: 3, thisMonth: 2, openAlerts: 1 })
    expect(await read('?actor=owner')).toMatchObject({ total: 2, thisMonth: 1, openAlerts: 1 })
    expect(await read('?app=catatkerja')).toMatchObject({ total: 1, thisMonth: 1 })
  })

  it('names a release by its version', async () => {
    const event = { kind: 'release', app: 'pairdraw', at: at(-5), detail: { version: 'v0.22.5' } }
    await createDb(env.DB)
      .insert(schema.events)
      .values({ id: 'r', ...event })
    const { items } = HistoryPage.parse(await get('/history'))
    expect(items[0]?.label).toBe('Rilis 0.22.5')
  })

  it('filters by app and by actor', async () => {
    await seed()
    expect(await ids('?app=catatkerja')).toEqual(['a2', 'e1'])
    expect(await ids('?actor=owner')).toEqual(['a2', 'a1'])
    expect(await ids('?actor=system&app=pairdraw')).toEqual(['e2'])
  })

  it.each([{}, { app: 'catatkerja' as const }, { actor: 'owner' as const }])(
    'reads through indexes: %o',
    async (filter) => {
      const queries = historyQueries(createDb(env.DB), filter, 20, at(-60))
      for (const [sql, plan] of await plansOf(queries)) {
        expect(plan, sql).toMatch(/USING (COVERING )?INDEX/)
      }
    },
  )
})
