import { describe, expect, it, vi } from 'vitest'
import { clickOf } from '../src/client/click-of'
import { withVisits } from '../src/server/visits'

function site() {
  const sent: { headers: Headers; body: string }[] = []
  const hq = {
    fetch: vi.fn(async (_: string, init: RequestInit) => {
      sent.push({ headers: new Headers(init.headers), body: String(init.body) })
      return new Response(null, { status: 204 })
    }),
  } as unknown as Fetcher
  const app = withVisits(async () => new Response('page'), { hq, keep: () => {} })
  return { sent, app }
}

const at = (path: string, init?: RequestInit) => new Request(`https://badrylabs.com${path}`, init)

describe('visits', () => {
  it('reports a page view with the visitor for the daily hash', async () => {
    const { sent, app } = site()
    await app(at('/', { headers: { 'cf-connecting-ip': '203.0.113.7', 'user-agent': 'Phone' } }))
    expect(sent.map((s) => JSON.parse(s.body))).toEqual([{ type: 'view', path: '/' }])
    expect(sent[0]?.headers.get('x-client-ip')).toBe('203.0.113.7')
    expect(sent[0]?.headers.get('x-client-agent')).toBe('Phone')
  })

  it('names a page with an English path of its own as hq knows it', async () => {
    const { sent, app } = site()
    for (const path of ['/privasi', '/en/privacy', '/en/ngobrol', '/en']) await app(at(path))
    expect(sent.map((s) => JSON.parse(s.body).path)).toEqual([
      '/privasi',
      '/en/privasi',
      '/en/ngobrol',
      '/en',
    ])
  })

  it('counts neither prefetches nor other paths', async () => {
    const { sent, app } = site()
    await app(at('/', { headers: { 'sec-purpose': 'prefetch' } }))
    await app(at('/favicon.ico'))
    expect(sent).toEqual([])
  })

  it('takes a click, and only a click, from this site', async () => {
    const { sent, app } = site()
    const click = JSON.stringify({ type: 'click', path: '/', app: 'awet' })
    expect((await app(at('/api/visits', { method: 'POST', body: click }))).status).toBe(204)
    await app(at('/api/visits', { method: 'POST', body: '{"type":"view","path":"/"}' }))
    const foreign = { method: 'POST', body: click, headers: { 'sec-fetch-site': 'cross-site' } }
    expect((await app(at('/api/visits', foreign))).status).toBe(404)
    expect(sent.map((s) => s.body)).toEqual([click])
  })
})

describe('the click a link counts as', () => {
  const github = 'https://github.com/BadryansahBangsawan'

  it('is the main link of the app, also when the download sits on GitHub', () => {
    expect(clickOf('https://catatkerja.com/', 'catatkerja')).toEqual({ app: 'catatkerja' })
    expect(clickOf(`${github}/pairdraw/releases/latest`, 'pairdraw')).toEqual({ app: 'pairdraw' })
    expect(clickOf('https://badrylabs.com/unduh/pairdraw/linux', 'pairdraw')).toEqual({
      app: 'pairdraw',
    })
  })

  it('is the code for a link to its repository, marked with the app or not', () => {
    for (const [repo, app] of [
      ['pairdraw', 'pairdraw'],
      ['Awet', 'awet'],
    ]) {
      expect(clickOf(`${github}/${repo}`, undefined)).toEqual({ app, target: 'repo' })
    }
    expect(clickOf(`${github}/Awet`, 'awet')).toEqual({ app: 'awet', target: 'repo' })
  })

  it('is nothing for a link that belongs to no app', () => {
    for (const href of [github, `${github}/lain`, 'https://contoh.id/Awet']) {
      expect(clickOf(href, undefined)).toBeNull()
    }
  })
})
