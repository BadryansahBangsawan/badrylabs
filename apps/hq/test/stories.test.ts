import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { ApiError, Ok, StoriesPage, Story } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { ownerApi } from './owner'

const db = () => createDb(env.DB)
const call = (path: string, method = 'GET', body?: unknown) =>
  owner(`/api/v1${path}`, {
    method,
    ...(body !== undefined && {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })

const story = (n: number, state: 'new' | 'read' = 'new') => ({
  id: `sty_${n}`,
  text: `Cerita rahasia nomor ${n} dari pengunjung.`,
  name: `Orang ${n}`,
  contact: `orang${n}@example.com`,
  locale: 'id' as const,
  state,
  idempotencyKey: `key-${n}`,
  requestHash: 'x',
  createdAt: new Date(Date.UTC(2026, 11, n)),
})

let owner: Awaited<ReturnType<typeof ownerApi>>
beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
  owner = await ownerApi()
})
beforeEach(async () => {
  await db().delete(schema.stories)
  await db().delete(schema.auditLog)
  await db()
    .insert(schema.stories)
    .values([story(1, 'read'), story(2), story(3)])
})

describe('owner stories', () => {
  it('lists newest first, in pages, with the number of new ones', async () => {
    const page = StoriesPage.parse(await (await call('/stories?pageSize=2')).json())
    expect(page).toMatchObject({ page: 1, pageSize: 2, total: 3, newCount: 2 })
    expect(page.items.map((s) => s.id)).toEqual(['sty_3', 'sty_2'])
    const read = StoriesPage.parse(await (await call('/stories?state=read')).json())
    expect(read).toMatchObject({ total: 1, newCount: 2, items: [{ id: 'sty_1' }] })
    expect((await call('/stories?state=nope')).status).toBe(400)
  })

  it('reads one and changes its state', async () => {
    expect(Story.parse(await (await call('/stories/sty_2')).json()).name).toBe('Orang 2')
    const patched = await call('/stories/sty_2', 'PATCH', { state: 'answered' })
    expect(Story.parse(await patched.json()).state).toBe('answered')
    expect(Story.parse(await (await call('/stories/sty_2')).json()).state).toBe('answered')
    expect((await call('/stories/sty_2', 'PATCH', { state: 'gone' })).status).toBe(400)
  })

  it('deletes for good and leaves an audit row without the words of the story', async () => {
    const response = await call('/stories/sty_2', 'DELETE')
    expect(Ok.parse(await response.json())).toEqual({ ok: true })
    expect((await db().select().from(schema.stories)).map((s) => s.id)).toEqual(['sty_1', 'sty_3'])
    const audit = await db().select().from(schema.auditLog)
    expect(audit).toMatchObject([
      { actor: 'owner', action: 'story.delete', target: 'sty_2', result: 'ok' },
    ])
    expect(JSON.stringify(audit)).not.toMatch(/rahasia|Orang 2|orang2@/)
  })

  it('answers not_found for a story that is not there, and audits nothing', async () => {
    for (const [method, body] of [['GET'], ['PATCH', { state: 'read' }], ['DELETE']] as const) {
      const response = await call('/stories/none', method, body)
      expect(response.status, method).toBe(404)
      expect(ApiError.parse(await response.json()).error.code).toBe('not_found')
    }
    expect(await db().select().from(schema.auditLog)).toEqual([])
  })
})
