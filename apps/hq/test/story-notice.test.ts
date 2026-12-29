import { env } from 'cloudflare:workers'
import { Alerts, Overview } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Channel, consumeAlerts, pendingAlerts } from '../src/server/monitor/deliver'
import { siteApi } from '../src/server/site-api'
import { freshDatabase, NOW } from './monitor-env'
import { ownerApi } from './owner'

const story = {
  text: 'Saya mau bikin aplikasi kasir untuk toko.',
  name: 'Sari',
  contact: 'sari@example.com',
  locale: 'id',
  turnstileToken: 'token-1',
}

const queued: string[] = []
const queue = {
  send: async (body: { alertId: string }) => void queued.push(body.alertId),
} as unknown as Env['ALERTS']

const post = (key: string, alerts = queue) =>
  siteApi.request(
    '/api/public/stories',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': key },
      body: JSON.stringify(story),
    },
    { ...env, TURNSTILE_SECRET_KEY: 'test-secret', ALERTS: alerts },
  )

const sent: string[] = []
const channels: Channel[] = [
  { name: 'telegram', configured: true, send: async (text) => void sent.push(text) },
]
const work = (now = NOW) =>
  consumeAlerts(
    { messages: queued.splice(0).map((alertId) => ({ body: { alertId }, ack() {} })) } as never,
    env,
    now,
    channels,
  )

beforeEach(async () => {
  await freshDatabase()
  queued.length = 0
  sent.length = 0
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ success: true }))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('a new story', () => {
  it('queues one message with a link and without what the visitor wrote', async () => {
    await Promise.all([post('key-0001'), post('key-0001')])
    await post('key-0001')
    await work()
    const [{ id } = { id: '' }] = await createDb(env.DB).select().from(schema.stories)
    expect(sent).toEqual([`📩 Cerita baru masuk\nhttps://hq.badrylabs.com/situs?cerita=${id}`])
    expect(await pendingAlerts(env)).toEqual([])
    const [row] = await createDb(env.DB).select().from(schema.alerts)
    expect(JSON.stringify(row)).not.toMatch(/sari|Sari|kasir/)
  })

  it('is stored also when the queue is down, and the message waits for the next run', async () => {
    const down = {
      send: async () => {
        throw new Error('queue down')
      },
    } as unknown as Env['ALERTS']
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect((await post('key-0002', down)).status).toBe(201)
    expect(await pendingAlerts(env)).toHaveLength(1)
  })

  it('obeys the newStory switch', async () => {
    await createDb(env.DB)
      .insert(schema.settings)
      .values({ key: 'notifications', value: { newStory: false }, updatedAt: NOW })
    await post('key-0003')
    await work()
    expect(sent).toEqual([])
    expect(await pendingAlerts(env)).toEqual([])
  })

  it('waits for the end of the quiet hours', async () => {
    await createDb(env.DB)
      .insert(schema.settings)
      .values({
        key: 'notifications',
        value: { quietHours: { from: '09:00', to: '11:00' } },
        updatedAt: NOW,
      })
    await post('key-0004')
    await work()
    expect(sent).toEqual([])
    expect(await pendingAlerts(env)).toHaveLength(1)
  })

  it('is not an alert on the dashboard', async () => {
    await post('key-0005')
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    const call = await ownerApi()
    const alerts = Alerts.parse(await (await call('/api/v1/alerts')).json())
    expect(alerts).toEqual({ open: [], closed: [] })
    const overview = Overview.parse(await (await call('/api/v1/overview')).json())
    expect(overview.openAlerts).toBe(0)
  })
})
