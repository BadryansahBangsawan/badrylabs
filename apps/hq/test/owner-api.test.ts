import { env } from 'cloudflare:workers'
import { Alerts, ApiError, HistoryPage, Settings } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it } from 'vitest'
import { historyQueries } from '../src/server/routes/history'
import { at, freshDatabase } from './monitor-env'
import { ownerApi } from './owner'

let call: Awaited<ReturnType<typeof ownerApi>>
beforeEach(async () => {
  await freshDatabase()
  call = await ownerApi()
})

const get = async (path: string, bindings: Env = env) =>
  (await call(`/api/v1${path}`, {}, bindings)).json()
const put = (body: unknown) =>
  call('/api/v1/settings', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
const { telegramConnected: _, ...input } = samples.saveSettings.normal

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

  it('filters by app and by actor', async () => {
    await seed()
    expect(await ids('?app=catatkerja')).toEqual(['a2', 'e1'])
    expect(await ids('?actor=owner')).toEqual(['a2', 'a1'])
    expect(await ids('?actor=system&app=pairdraw')).toEqual(['e2'])
  })

  it.each([{}, { app: 'catatkerja' as const }, { actor: 'owner' as const }])(
    'reads through indexes: %o',
    async (filter) => {
      for (const query of historyQueries(createDb(env.DB), filter, 20)) {
        const { sql, params } = query.toSQL()
        const { results } = await env.DB.prepare(`explain query plan ${sql}`)
          .bind(...params)
          .all<{ detail: string }>()
        expect(results.map((row) => row.detail).join('; '), sql).toMatch(/USING (COVERING )?INDEX/)
      }
    },
  )
})
