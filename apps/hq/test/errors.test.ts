import { env } from 'cloudflare:workers'
import type { ErrorReport } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../src/server/api'
import { closedTitle } from '../src/server/monitor/deliver'
import { runTick } from '../src/server/monitor/jobs'
import { siteApi } from '../src/server/site-api'
import { freshDatabase, monitorEnv } from './monitor-env'

const db = () => createDb(env.DB)
const report: ErrorReport = {
  message: 'TypeError: boom',
  script: '/assets/main-BuD23v8gAbCdEfGhIjKlMn.js',
  line: 7,
  path: '/ngobrol',
  version: '0.1.0+abc',
}
const post = (body: unknown, ip = '203.0.113.7', headers: Record<string, string> = {}) =>
  siteApi.request(
    '/api/public/errors',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-client-ip': ip, ...headers },
      body: JSON.stringify(body),
    },
    env,
  )
const own = (body: unknown, headers: Record<string, string> = {}) =>
  api.request(
    '/api/errors',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cf-connecting-ip': '198.51.100.9',
        ...headers,
      },
      body: JSON.stringify(body),
    },
    env,
  )
const rows = () => db().select().from(schema.appErrors)
const messages = () => db().select().from(schema.alerts)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-29T05:00:00Z') })
  await freshDatabase()
})

describe('errors of a browser', () => {
  it('are one row per error and version, and one message however often they come', async () => {
    for (let i = 0; i < 3; i++) expect((await post(report)).status).toBe(204)
    vi.setSystemTime(new Date('2026-12-29T05:05:00Z'))
    await post({ ...report, path: '/en/ngobrol' })
    expect(await rows()).toMatchObject([
      {
        app: 'web',
        side: 'browser',
        message: 'TypeError: boom',
        script: report.script,
        line: 7,
        path: '/ngobrol',
        version: '0.1.0+abc',
        count: 4,
        firstAt: new Date('2026-12-29T05:00:00Z'),
        lastAt: new Date('2026-12-29T05:05:00Z'),
      },
    ])
    const sent = await messages()
    expect(sent).toHaveLength(1)
    // Born closed: nothing is "still wrong" and no "over" message follows.
    expect(sent[0]).toMatchObject({ kind: 'errors_up', sentAt: null })
    expect(sent[0]?.closedAt).not.toBeNull()
    expect(sent[0]?.closedSentAt).not.toBeNull()
    expect(sent[0]?.detail).toContain('TypeError: boom')
  })

  it('come from the dashboard too, on its public address, without a sign-in', async () => {
    expect((await own(report)).status).toBe(204)
    expect(await rows()).toMatchObject([{ app: 'hq', side: 'browser' }])
  })

  it('refuse another site, a big body and another shape', async () => {
    expect((await own(report, { 'sec-fetch-site': 'cross-site' })).status).toBe(404)
    expect((await post({ ...report, message: 'x'.repeat(5000) })).status).toBe(400)
    expect((await post({ ...report, script: 'chrome-extension://a/b.js' })).status).toBe(400)
    expect((await post({ ...report, version: 'a b' })).status).toBe(400)
    expect((await own({ message: 'x' })).status).toBe(400)
    expect(await rows()).toEqual([])
  })

  it('store no query, typed text, address, cookie or agent', async () => {
    await post(
      {
        ...report,
        message: 'SyntaxError: "rahasia saya" from sari@contoh.id',
        script: '/a.js?token=rahasia',
        path: '/ngobrol?nama=rahasia',
        cookie: 'rahasia',
      },
      '203.0.113.7',
      { 'x-client-agent': 'Mozilla rahasia', cookie: 's=rahasia' },
    )
    const stored = JSON.stringify([await rows(), await messages()])
    expect(stored).not.toMatch(/rahasia|sari|203\.0|Mozilla/)
    expect(stored).toContain('/a.js')
  })

  it('stop one visitor after ten in an hour, with a time to wait', async () => {
    for (let i = 0; i < 10; i++) await post(report)
    const refused = await post(report)
    expect(refused.status).toBe(429)
    expect(refused.headers.get('retry-after')).toBe('3600')
    expect((await rows())[0]?.count).toBe(10)
  })

  it('stop a flood from many visitors: ten new errors and 200 reports an hour', async () => {
    for (let line = 1; line <= 15; line++) await post({ ...report, line }, `198.18.0.${line}`)
    expect(await rows()).toHaveLength(10)
    expect(await messages()).toHaveLength(10)
    for (let i = 0; i < 200; i++) await post({ ...report, line: 1 }, `198.19.${i}.1`)
    const total = (await rows()).reduce((sum, row) => sum + row.count, 0)
    // 15 of the 200 of this hour went to the new ones.
    expect(total).toBe(10 + 185)
  })
})

describe('the message about an error', () => {
  it('is not called over in the list: nobody knows that it is', () => {
    const title = 'Error baru di situs (browser)'
    expect(closedTitle({ key: 'error:abc', kind: 'errors_up', title })).toBe(title)
    expect(closedTitle({ key: 'errors:web', kind: 'errors_up', title })).toBe(`Selesai: ${title}`)
  })
})

describe('a flood from browsers', () => {
  it('does not silence what a server reports', async () => {
    for (let line = 1; line <= 15; line++) await post({ ...report, line }, `198.18.0.${line}`)
    for (let i = 0; i < 200; i++) await post({ ...report, line: 1 }, `198.19.${i}.1`)
    expect((await post({ ...report, side: 'server', message: 'RangeError' })).status).toBe(204)
    expect((await rows()).filter((row) => row.side === 'server')).toHaveLength(1)
  })
})

describe('old errors', () => {
  it('go thirty days after they were last seen, with the counts of their limits', async () => {
    await post(report)
    await post({ ...report, line: 8 })
    // Every download of the Android app counts too.
    await api.request('/api/android/release/2', {}, env)
    vi.setSystemTime(new Date('2027-01-27T05:00:00Z'))
    await post({ ...report, line: 8 })
    vi.setSystemTime(new Date('2027-01-29T17:00:00Z'))
    await runTick(monitorEnv(), new Date())
    expect((await rows()).map((row) => row.line)).toEqual([8])
    const limits = await db().select().from(schema.rateLimits)
    expect(limits.filter((row) => /^(error|apk):/.test(row.key))).toEqual([])
  })
})

describe('a crash of the Android app', () => {
  const crash = {
    kinds: ['java.util.ConcurrentModificationException', 'java.lang.IllegalStateException'],
    place: 'com.badrylabs.hq.ui.UpdateKt.Install$lambda$3',
    line: 120,
    versionName: '1.0.0',
    android: 36,
  }
  const send = (body: unknown, ip = '198.51.100.9') =>
    api.request(
      '/api/errors/android',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
        body: JSON.stringify(body),
      },
      env,
    )

  it('reaches the owner once, with its kind, place and version', async () => {
    for (let i = 0; i < 2; i++) expect((await send(crash)).status).toBe(204)
    expect(await rows()).toMatchObject([{ app: 'hq', side: 'app', count: 2, version: '1.0.0' }])
    expect(await messages()).toMatchObject([
      {
        title: 'Aplikasi Android berhenti mendadak',
        detail:
          'ConcurrentModificationException < IllegalStateException\n' +
          'UpdateKt#Install$lambda$3:120 di Android 36\nversi 1.0.0',
      },
    ])
    // The row keeps the whole names.
    expect(await rows()).toMatchObject([{ message: crash.kinds.join(' < '), script: crash.place }])
  })

  it('brings no link of a stranger into the chat of the owner', async () => {
    const kinds = ['jahat.example.com', 'www.jahat.example.com.']
    for (const place of ['jahat.example.com', 'a.jahat.example.com.']) {
      expect((await send({ ...crash, kinds, place })).status).toBe(204)
    }
    expect(await messages()).toHaveLength(2)
    for (const { detail } of await messages()) expect(detail).not.toMatch(/[a-z]\.[a-z]/i)
    expect((await send({ ...crash, versionName: 'jahat.example.com' })).status).toBe(400)
  })

  it('has room for names of code only', async () => {
    for (const wrong of [
      { ...crash, kinds: ['Rina <rina@contoh.id>'] },
      { ...crash, place: 'https://contoh.id/x' },
      { ...crash, kinds: [] },
      { ...crash, line: -1 },
      'x',
    ]) {
      expect((await send(wrong)).status).toBe(400)
    }
    expect(await rows()).toEqual([])
  })

  it('is limited per visitor', async () => {
    for (let i = 0; i < 10; i++) expect((await send({ ...crash, line: i })).status).toBe(204)
    expect((await send(crash)).status).toBe(429)
  })
})
