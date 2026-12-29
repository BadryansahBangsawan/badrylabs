import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { ApiError, PublicStoryReceipt } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, describe, expect, it } from 'vitest'
import { api } from '../src/server/api'
import { siteApi } from '../src/server/site-api'

const story = {
  text: 'Saya mau bikin aplikasi kasir untuk toko.',
  name: 'Sari',
  contact: 'sari@example.com',
  locale: 'id',
  turnstileToken: 'token-1',
}

const post = (body: unknown, key?: string) =>
  siteApi.request(
    '/api/public/stories',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(key && { 'idempotency-key': key }) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    },
    env,
  )

const rows = () => createDb(env.DB).select().from(schema.stories)

beforeAll(() => applyD1Migrations(env.DB, env.TEST_MIGRATIONS))

describe('POST /api/public/stories', () => {
  it('stores one story when the same key arrives twice at once, and again later', async () => {
    const [first, second] = await Promise.all([post(story, 'key-1'), post(story, 'key-1')])
    // A retry carries a fresh bot-check token; it is still the same story.
    const third = await post({ ...story, turnstileToken: 'token-2' }, 'key-1')
    const ids = await Promise.all(
      [first, second, third].map(async (r) => PublicStoryReceipt.parse(await r.json()).id),
    )
    expect([first.status, second.status, third.status]).toEqual([201, 201, 201])
    expect(new Set(ids).size).toBe(1)
    expect(await rows()).toMatchObject([{ id: ids[0], name: 'Sari', state: 'new' }])
  })

  it('refuses a used key with another story', async () => {
    await post(story, 'key-2')
    const response = await post({ ...story, text: 'Cerita yang lain sama sekali.' }, 'key-2')
    expect(response.status).toBe(409)
    expect(ApiError.parse(await response.json()).error.code).toBe('conflict')
  })

  it('refuses a story without a key, with a bad field or with broken JSON', async () => {
    const before = (await rows()).length
    const noKey = await post(story)
    const badField = await post({ ...story, contact: 'nope' }, 'key-3')
    const broken = await post('{', 'key-4')
    expect([noKey.status, badField.status, broken.status]).toEqual([400, 400, 400])
    expect(ApiError.parse(await badField.json()).error).toMatchObject({
      code: 'invalid_request',
      field: 'contact',
    })
    expect(await rows()).toHaveLength(before)
  })

  it('is not served by the public API of the dashboard', async () => {
    const response = await api.request('/api/public/stories', { method: 'POST' }, env)
    expect(response.status).toBe(404)
  })
})
