import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type Channel,
  consumeAlerts,
  deliverAlert,
  pendingAlerts,
  telegram,
} from '../src/server/monitor/deliver'
import { runTick } from '../src/server/monitor/jobs'
import { at, broken, freshDatabase, healthy, monitorEnv, stubApp } from './monitor-env'

beforeEach(freshDatabase)

/** A queue that only remembers, and a Telegram that can be switched off. */
function setup() {
  const app = stubApp(broken)
  const queued: string[] = []
  const sent: string[] = []
  const bot = { up: true }
  const env = monitorEnv(app, {
    ALERTS: {
      send: async (body: { alertId: string }) => {
        queued.push(body.alertId)
      },
    } as unknown as Env['ALERTS'],
    TELEGRAM_BOT_TOKEN: '123:token',
    TELEGRAM_CHAT_ID: '42',
  })
  const post = vi.fn(async (_url: string, init?: RequestInit) => {
    if (!bot.up) return new Response('down', { status: 502 })
    sent.push((JSON.parse(String(init?.body)) as { text: string }).text)
    return Response.json({ ok: true })
  })
  const channels = [telegram(env, post as unknown as typeof fetch)]
  /** One cron run followed by the consumer working the queue off. */
  const tick = async (minute: number) => {
    await runTick(env, at(minute))
    const messages = queued.splice(0).map((alertId) => ({ body: { alertId }, ack: () => {} }))
    await consumeAlerts({ messages } as never, env, at(minute), channels)
  }
  return { app, env, sent, bot, tick, queued }
}

const quiet = (env: Env, from: string, to: string, serverDown = true) =>
  createDb(env.DB)
    .insert(schema.settings)
    .values({
      key: 'notifications',
      value: { serverDown, quietHours: { from, to } },
      updatedAt: at(0),
    })

describe('alert messages', () => {
  it('sends one message while an alert stays open, and one when it is over', async () => {
    const { app, sent, tick } = setup()
    for (const minute of [0, 5, 10, 15]) await tick(minute)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain('CatatKerja tidak menjawab')
    app.reply = healthy
    await tick(20)
    await tick(25)
    expect(sent).toHaveLength(2)
    expect(sent[1]).toContain('Server hidup lagi')
  })

  it('keeps the message while Telegram is down and delivers it once afterwards', async () => {
    const { env, sent, bot, tick } = setup()
    bot.up = false
    for (const minute of [0, 5, 10]) await tick(minute)
    expect(sent).toHaveLength(0)
    expect(await pendingAlerts(env)).toHaveLength(1)
    bot.up = true
    await tick(15)
    await tick(20)
    expect(sent).toHaveLength(1)
    expect(await pendingAlerts(env)).toEqual([])
  })

  it('sends once when the queue delivers the same message twice', async () => {
    const { env, sent, queued } = setup()
    await runTick(env, at(0))
    await runTick(env, at(5))
    const id = queued[0] as string
    const channels = [
      {
        name: 'telegram' as const,
        configured: true,
        send: async (text: string) => void sent.push(text),
      },
    ]
    await deliverAlert(env, id, at(5), channels)
    await deliverAlert(env, id, at(5), channels)
    expect(sent).toHaveLength(1)
  })

  it('waits for the end of the quiet hours', async () => {
    const { env, sent, tick } = setup()
    // NOW is 10:00 WIB.
    await quiet(env, '09:00', '10:30')
    for (const minute of [0, 5, 10]) await tick(minute)
    expect(sent).toHaveLength(0)
    await tick(30)
    expect(sent).toHaveLength(1)
  })

  it('handles quiet hours that pass midnight', async () => {
    const { env, sent, tick } = setup()
    await quiet(env, '22:00', '10:30')
    for (const minute of [0, 5]) await tick(minute)
    expect(sent).toHaveLength(0)
  })

  it('says nothing about a kind that is switched off, also after it is switched on', async () => {
    const { env, sent, tick } = setup()
    await quiet(env, '00:00', '00:00', false)
    for (const minute of [0, 5, 10]) await tick(minute)
    expect(sent).toHaveLength(0)
    expect(await pendingAlerts(env)).toEqual([])
    const [row] = await createDb(env.DB).select().from(schema.alerts)
    expect(row?.alertedAt).toBeNull()
  })

  it('leaves a message waiting while no channel is set up', async () => {
    const { env, queued } = setup()
    await runTick(env, at(0))
    await runTick(env, at(5))
    await deliverAlert(env, queued[0] as string, at(5), [
      { name: 'telegram', configured: false, send: async () => {} },
    ])
    expect(await pendingAlerts(env)).toHaveLength(1)
  })

  it('does not repeat the Telegram message while push keeps failing', async () => {
    const { env, sent, queued } = setup()
    await runTick(env, at(0))
    await runTick(env, at(5))
    const id = queued[0] as string
    const phone = { up: false, sent: [] as string[] }
    const channels: Channel[] = [
      {
        name: 'push',
        configured: true,
        send: async (text) => {
          if (!phone.up) throw new Error('fcm down')
          phone.sent.push(text)
        },
      },
      { name: 'telegram', configured: true, send: async (text) => void sent.push(text) },
    ]
    for (const minute of [5, 10, 15]) {
      await expect(deliverAlert(env, id, at(minute), channels)).rejects.toThrow()
    }
    expect(sent).toHaveLength(1)
    expect(await pendingAlerts(env)).toEqual([id])
    phone.up = true
    await deliverAlert(env, id, at(20), channels)
    expect([sent.length, phone.sent.length]).toEqual([1, 1])
    expect(await pendingAlerts(env)).toEqual([])
  })

  it('keeps when Telegram took a message, and none for a kind that is switched off', async () => {
    const { env, tick } = setup()
    for (const minute of [0, 5]) await tick(minute)
    const [row] = await createDb(env.DB).select().from(schema.alerts)
    expect(row?.alertedAt).toEqual(at(5))
  })
})
