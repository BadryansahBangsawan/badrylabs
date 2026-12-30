import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { ApiError, PublicStoryReceipt } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../src/server/api'
import { siteApi } from '../src/server/site-api'

const story = {
  text: 'Saya mau bikin aplikasi kasir untuk toko.',
  name: 'Sari',
  contact: 'sari@example.com',
  locale: 'id',
  turnstileToken: 'token-1',
}

const post = (body: unknown, key?: string, ip = '203.0.113.7') =>
  siteApi.request(
    '/api/public/stories',
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-client-ip': ip,
        ...(key && { 'idempotency-key': key }),
      },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    },
    { ...env, TURNSTILE_SECRET_KEY: 'test-secret' },
  )

/** Turnstile as it behaves: any token passes except `bad`. */
const siteverify = async (_: unknown, init?: RequestInit) =>
  Response.json({ success: new URLSearchParams(String(init?.body)).get('response') !== 'bad' })

const rows = () => createDb(env.DB).select().from(schema.stories)

beforeAll(() => applyD1Migrations(env.DB, env.TEST_MIGRATIONS))
beforeEach(async () => {
  await createDb(env.DB).delete(schema.rateLimits)
  vi.spyOn(globalThis, 'fetch').mockImplementation(siteverify)
})
afterEach(() => vi.restoreAllMocks())

describe('POST /api/public/stories', () => {
  it('stores one story when the same key arrives twice at once, and again later', async () => {
    const [first, second] = await Promise.all([post(story, 'key-0001'), post(story, 'key-0001')])
    // A retry carries a fresh bot-check token; it is still the same story.
    const third = await post({ ...story, turnstileToken: 'token-2' }, 'key-0001')
    const ids = await Promise.all(
      [first, second, third].map(async (r) => PublicStoryReceipt.parse(await r.json()).id),
    )
    expect([first.status, second.status, third.status]).toEqual([201, 201, 201])
    expect(new Set(ids).size).toBe(1)
    expect(await rows()).toMatchObject([{ id: ids[0], name: 'Sari', state: 'new' }])
  })

  it('refuses a used key with another story', async () => {
    await post(story, 'key-0002')
    const response = await post({ ...story, text: 'Cerita yang lain sama sekali.' }, 'key-0002')
    expect(response.status).toBe(409)
    expect(ApiError.parse(await response.json()).error.code).toBe('conflict')
  })

  it('refuses a story without a key, with a bad field or with broken JSON', async () => {
    const before = (await rows()).length
    const noKey = await post(story)
    const badField = await post({ ...story, contact: 'nope' }, 'key-0003')
    const broken = await post('{', 'key-0004')
    expect([noKey.status, badField.status, broken.status]).toEqual([400, 400, 400])
    expect(ApiError.parse(await badField.json()).error).toMatchObject({
      code: 'invalid_request',
      field: 'contact',
    })
    expect(await rows()).toHaveLength(before)
  })

  it('refuses a missing or wrong bot-check token, a filled honeypot and oversize text', async () => {
    const before = (await rows()).length
    const { turnstileToken: _, ...noToken } = story
    const answers = await Promise.all([
      post(noToken, 'key-0005'),
      post({ ...story, turnstileToken: 'bad' }, 'key-0006'),
      post({ ...story, website: 'https://spam.example' }, 'key-0007'),
      post({ ...story, text: 'a'.repeat(2001) }, 'key-0008'),
      post({ ...story, text: 'a'.repeat(20_000) }, 'key-0009'),
    ])
    expect(answers.map((r) => r.status)).toEqual([400, 403, 403, 400, 400])
    expect(await rows()).toHaveLength(before)
  })

  it('takes no story while Turnstile cannot be asked', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))
    const response = await post(story, 'key-0010')
    expect(response.status).toBe(503)
  })

  it('lets a few of 100 posts in a row arrive, and keeps no address', async () => {
    await createDb(env.DB).delete(schema.stories)
    const statuses: number[] = []
    for (let i = 0; i < 100; i++) statuses.push((await post(story, `flood-key-${i}`)).status)
    expect(statuses.filter((s) => s === 201)).toHaveLength(5)
    expect(statuses.filter((s) => s === 429)).toHaveLength(95)
    expect(await rows()).toHaveLength(5)
    expect((await post(story, 'other-caller-key', '198.51.100.9')).status).toBe(201)
    const counted = JSON.stringify(await createDb(env.DB).select().from(schema.rateLimits))
    expect(counted).not.toMatch(/203\.0\.113|198\.51\.100/)
  })

  it('is not served by the public API of the dashboard', async () => {
    const response = await api.request('/api/public/stories', { method: 'POST' }, env)
    expect(response.status).toBe(404)
  })
})
