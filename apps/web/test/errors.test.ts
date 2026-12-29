import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { withErrors } from '../src/server/errors'

const report = {
  message: 'TypeError: boom',
  script: '/assets/main.js',
  line: 7,
  path: '/',
  version: '0.1.0+abc',
}
const rows = () => createDb(env.HQ_DB).select().from(schema.appErrors)

function site(app: () => Response | Promise<Response>, hq: Fetcher = env.HQ) {
  const kept: Promise<unknown>[] = []
  const handle = withErrors(app, { hq, keep: (work) => void kept.push(work) })
  return async (path = '/', init?: RequestInit) => {
    const response = await handle(new Request(`https://badrylabs.com${path}`, init))
    await Promise.all(kept)
    return response
  }
}
const post = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: 'POST',
  headers: { 'cf-connecting-ip': '203.0.113.7', ...headers },
  body: JSON.stringify(body),
})
const page = () => new Response('page')

vi.spyOn(console, 'error').mockImplementation(() => {})

beforeAll(async () => {
  await applyD1Migrations(env.HQ_DB, env.TEST_MIGRATIONS)
})
beforeEach(async () => {
  await env.HQ_DB.exec('delete from app_errors')
  await env.HQ_DB.exec('delete from rate_limits')
})

describe('errors of the public site', () => {
  it('takes a browser report to hq, and no claim about where it happened', async () => {
    const response = await site(page)('/api/errors', post({ ...report, side: 'server' }))
    expect(response.status).toBe(204)
    expect(await rows()).toMatchObject([{ app: 'web', side: 'browser', count: 1 }])
  })

  it('refuses another site, another shape and a big body', async () => {
    const ask = site(page)
    const foreign = post(report, { 'sec-fetch-site': 'cross-site' })
    expect((await ask('/api/errors', foreign)).status).toBe(404)
    expect((await ask('/api/errors', post({ message: 'x' }))).status).toBe(204)
    expect((await ask('/api/errors', post({ ...report, message: 'x'.repeat(5000) }))).status).toBe(
      204,
    )
    expect(await rows()).toEqual([])
  })

  it('tells hq what nothing caught, and still answers', async () => {
    const response = await site(() => {
      throw new TypeError('rahasia')
    })('/ngobrol?nama=rahasia')
    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ error: { code: 'internal' } })
    const [row] = await rows()
    expect(row).toMatchObject({ app: 'web', side: 'server', message: 'TypeError' })
    expect(JSON.stringify(row)).not.toContain('rahasia')
  })

  it('tells hq about a page that answers 500', async () => {
    const html = { status: 500, headers: { 'content-type': 'text/html' } }
    await site(() => new Response('<p>', html))('/')
    expect(await rows()).toMatchObject([{ message: 'HTTP 500', side: 'server' }])
  })

  it('answers as before when hq is not there', async () => {
    const down = { fetch: () => Promise.reject(new Error('down')) } as unknown as Fetcher
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const response = await site(() => {
      throw new Error('x')
    }, down)('/')
    expect(response.status).toBe(500)
    expect((await site(page, down)('/api/errors', post(report))).status).toBe(204)
  })
})
