import { PushData } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it } from 'vitest'
import { recordStatements } from '../src/server/auth/record'
import { recordError } from '../src/server/errors/store'
import { raise, resolve } from '../src/server/monitor/alerts'
import {
  type Channel,
  channelsOf,
  deliverAlert,
  pendingAlerts,
} from '../src/server/monitor/deliver'
import type { Sent } from '../src/server/monitor/fcm'
import { settleJob } from '../src/server/monitor/job-alerts'
import { push } from '../src/server/monitor/push'
import { storyNotice } from '../src/server/monitor/story-notice'
import { at, freshDatabase, monitorEnv } from './monitor-env'

const env = monitorEnv(undefined, {
  FCM_SERVICE_ACCOUNT: '{}',
  ALERTS: { send: async () => {} } as unknown as Env['ALERTS'],
})
const db = () => createDb(env.DB)

async function addPhone(address: string) {
  await db()
    .insert(schema.session)
    .values({ id: address, token: address, userId: 'u', expiresAt: new Date('2099-01-01') })
  await db()
    .insert(schema.devices)
    .values({
      id: address,
      fcmToken: address,
      appVersion: '1',
      sessionId: address,
      createdAt: at(0),
    })
}

/** Phones that only remember; `answers` says what one does instead of taking the message. */
function phones() {
  const got: { address: string; data: Record<string, string>; urgent: boolean }[] = []
  const answers: Record<string, 'down' | Sent> = {}
  const channel = push(env, async (address, data, urgent) => {
    if (answers[address] === 'down') throw new Error('fcm http 503')
    if (answers[address] === 'dead') return 'dead'
    got.push({ address, data, urgent })
    return 'sent'
  })
  return { got, answers, channel }
}

async function deliverAll(channels: Channel[], minute: number) {
  for (const id of await pendingAlerts(env)) await deliverAlert(env, id, at(minute), channels)
}

beforeEach(async () => {
  await freshDatabase()
  await db().insert(schema.user).values({ id: 'u', name: 'Pemilik', email: 'owner@contoh.id' })
})

const alertId = async (key: string) =>
  (await db().select().from(schema.alerts)).find((row) => row.key === key)?.id as string

const down = () =>
  raise(db(), at(0), {
    key: 'down:catatkerja',
    kind: 'server_down',
    app: 'catatkerja',
    title: 'CatatKerja tidak menjawab',
    detail: 'http 500',
  })

/** Exactly what left the server, checked against the contract on the way. */
const sent = (got: ReturnType<typeof phones>['got']) =>
  got.splice(0).map(({ data, urgent }) => ({ data: PushData.parse(data), urgent }))

describe('what a phone is told', () => {
  beforeEach(() => addPhone('a'))

  it('about a server that stops and comes back', async () => {
    const { got, channel } = phones()
    await down()
    await deliverAll([channel], 0)
    const id = await alertId('down:catatkerja')
    const about = { kind: 'server_down', app: 'catatkerja', alertId: id }
    expect(sent(got)).toEqual([
      {
        data: { ...about, title: 'CatatKerja tidak menjawab', body: 'http 500' },
        urgent: true,
      },
    ])
    await resolve(db(), at(20), 'down:catatkerja')
    await deliverAll([channel], 20)
    expect(sent(got)).toEqual([
      {
        data: {
          ...about,
          title: 'Server hidup lagi',
          body: 'catatkerja · 20 menit, sampai 10:20 WIB',
          closed: 'true',
        },
        urgent: false,
      },
    ])
  })

  it('about a new story: its id, and nothing the visitor wrote', async () => {
    const { got, channel } = phones()
    await db()
      .insert(schema.stories)
      .values({
        id: 'cerita-1',
        text: 'isi yang pribadi',
        name: 'Nama Pengirim',
        contact: '081234567890',
        locale: 'id',
        idempotencyKey: 'k',
        requestHash: 'h',
        createdAt: at(0),
      })
    await storyNotice(env, 'cerita-1', at(0).getTime()).run()
    await deliverAll([channel], 0)
    expect(sent(got)).toEqual([
      {
        data: {
          kind: 'new_story',
          title: 'Cerita baru masuk',
          body: 'Ketuk untuk membacanya.',
          storyId: 'cerita-1',
        },
        urgent: false,
      },
    ])
  })

  it('about a job that keeps failing', async () => {
    const { got, channel } = phones()
    await settleJob(env, 'backup', false, at(0))
    await settleJob(env, 'backup', false, at(5))
    await deliverAll([channel], 5)
    expect(sent(got)).toEqual([
      {
        data: {
          kind: 'job_failed',
          title: 'Cadangan database gagal',
          body: 'Dua kali berturut-turut gagal. Lihat log badrylabs-hq.',
          alertId: await alertId('job:backup'),
        },
        urgent: false,
      },
    ])
  })

  it('about a change of the account', async () => {
    const { got, channel } = phones()
    await env.DB.batch(
      recordStatements('security.password', { sql: '1', params: [] }, at(0).getTime()).map((s) =>
        env.DB.prepare(s.sql).bind(...s.params),
      ),
    )
    await deliverAll([channel], 0)
    const [first] = sent(got)
    expect(first).toMatchObject({
      data: { kind: 'security', title: 'Kata sandi hq diganti' },
      urgent: true,
    })
    expect(Object.keys(first?.data ?? {}).sort()).toEqual(['alertId', 'body', 'kind', 'title'])
  })

  it('about an error report, cut to what a message can hold', async () => {
    const { got, channel } = phones()
    await recordError(
      env,
      {
        app: 'web',
        side: 'browser',
        message: `gagal untuk budi@contoh.id ${'é😀 '.repeat(600)}`,
        script: '/app.js',
        line: 1,
        path: '/',
        version: '1',
      },
      at(0).getTime(),
    )
    await deliverAll([channel], 0)
    const [first] = sent(got)
    expect(first).toMatchObject({ data: { kind: 'errors_up' }, urgent: true })
    expect(first?.data.body).not.toContain('budi@contoh.id')
    expect(new TextEncoder().encode(JSON.stringify(first?.data)).length).toBeLessThan(4096)
  })
})

describe('sending to several phones', () => {
  beforeEach(async () => {
    await addPhone('a')
    await addPhone('b')
    await down()
  })

  const telegramStub = () => {
    const texts: string[] = []
    const channel: Channel = {
      name: 'telegram',
      configured: true,
      send: async (text) => void texts.push(text),
    }
    return { texts, channel }
  }

  it('tries a failed one again, without repeating the others or Telegram', async () => {
    const { got, answers, channel } = phones()
    const telegram = telegramStub()
    const id = (await pendingAlerts(env))[0] as string
    answers.b = 'down'
    for (const minute of [0, 5]) {
      await expect(deliverAlert(env, id, at(minute), [telegram.channel, channel])).rejects.toThrow()
    }
    expect(got.map((one) => one.address)).toEqual(['a'])
    expect(await pendingAlerts(env)).toEqual([id])
    delete answers.b
    await deliverAlert(env, id, at(10), [telegram.channel, channel])
    expect(got.map((one) => one.address)).toEqual(['a', 'b'])
    expect(telegram.texts).toHaveLength(1)
    expect(await pendingAlerts(env)).toEqual([])
    // The closing message goes to both again.
    await resolve(db(), at(15), 'down:catatkerja')
    await deliverAll([telegram.channel, channel], 15)
    expect(got.map((one) => one.address).sort()).toEqual(['a', 'a', 'b', 'b'])
  })

  it('forgets an address Google calls dead and is done with the message', async () => {
    const { got, answers, channel } = phones()
    answers.b = 'dead'
    await deliverAll([channel], 0)
    expect(got.map((one) => one.address)).toEqual(['a'])
    expect((await db().select().from(schema.devices)).map((row) => row.id)).toEqual(['a'])
    expect(await pendingAlerts(env)).toEqual([])
  })
})

describe('the push channel', () => {
  it('is set up only with the service account', () => {
    const channel = (bindings: Env) => channelsOf(bindings).find((each) => each.name === 'push')
    expect(channel(env)?.configured).toBe(true)
    expect(channel(monitorEnv())?.configured).toBe(false)
  })
})
