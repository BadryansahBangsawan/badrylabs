import { env } from 'cloudflare:workers'
import { type AndroidRelease, AndroidReleases, ApiError } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { beforeEach, describe, expect, it } from 'vitest'
import { api } from '../src/server/api'
import { MIN_APP_VERSION } from '../src/server/app-version'
import { NEWEST_KEY, packageKey } from '../src/server/routes/android'
import { freshDatabase } from './monitor-env'

const bytes = Uint8Array.from({ length: 5_000 }, (_, i) => i % 251)
const release = samples.getAndroidRelease.normal.newest satisfies AndroidRelease

const get = (path: string, headers: Record<string, string> = {}) =>
  api.request(`/api/android/release${path}`, { headers }, env)
const bodyOf = async (response: Response) => new Uint8Array(await response.arrayBuffer())

beforeEach(freshDatabase)

describe('the newest version', () => {
  it('is nothing before the first release', async () => {
    const answer = AndroidReleases.parse(await (await get('')).json())
    expect(answer).toEqual({ newest: null, minimum: MIN_APP_VERSION })
  })

  it('is told to a phone that is too old and signed out, and never from a cache', async () => {
    await env.RELEASES.put(NEWEST_KEY, JSON.stringify(release))
    const response = await get('', { 'x-app-version': '0' })
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(AndroidReleases.parse(await response.json()).newest).toEqual(release)
  })

  it('is an error, not an empty answer, when the file cannot be read', async () => {
    await env.RELEASES.put(NEWEST_KEY, JSON.stringify({ ...release, sha256: 'x' }))
    expect((await get('')).status).toBe(500)
  })
})

describe('the file of a version', () => {
  beforeEach(async () => {
    await env.RELEASES.put(packageKey(2), bytes)
  })

  it('comes whole, with its size, and may be kept forever', async () => {
    const response = await get('/2')
    expect(response.status).toBe(200)
    expect(response.headers.get('content-length')).toBe('5000')
    expect(response.headers.get('content-type')).toBe('application/vnd.android.package-archive')
    expect(response.headers.get('cache-control')).toContain('immutable')
    expect(await bodyOf(response)).toEqual(bytes)
  })

  it('goes on where a download broke', async () => {
    const response = await get('/2', { range: 'bytes=4096-' })
    expect(response.status).toBe(206)
    expect(response.headers.get('content-range')).toBe('bytes 4096-4999/5000')
    expect(response.headers.get('content-length')).toBe('904')
    expect(await bodyOf(response)).toEqual(bytes.slice(4096))
  })

  it('has nothing after its end', async () => {
    const response = await get('/2', { range: 'bytes=5000-' })
    expect(response.status).toBe(416)
    expect(response.headers.get('content-range')).toBe('bytes */5000')
  })

  it.each(['/3', '/newest.json', '/0', '/2.apk', '/..%2Fnewest.json'])(
    'is not found: %s',
    async (path) => {
      const response = await get(path)
      expect(response.status).toBe(404)
      expect(ApiError.parse(await response.json()).error.code).toBe('not_found')
    },
  )

  it('is limited for each visitor', async () => {
    const from = (ip: string) => get('/2', { 'cf-connecting-ip': ip, range: 'bytes=4999-' })
    for (let i = 0; i < 60; i++) expect((await from('192.0.2.1')).status).toBe(206)
    const refused = await from('192.0.2.1')
    expect(refused.status).toBe(429)
    expect(refused.headers.get('retry-after')).toBe('3600')
    expect((await from('192.0.2.2')).status).toBe(206)
  })
})
