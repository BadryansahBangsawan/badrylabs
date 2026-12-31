import { env } from 'cloudflare:workers'
import { ApiError } from '@badrylabs/contract'
import { beforeEach, describe, expect, it } from 'vitest'
import { api } from '../src/server/api'
import { MIN_APP_VERSION, RELEASE_PATH } from '../src/server/app-version'
import { freshDatabase } from './monitor-env'
import { createOwner, ORIGIN, signedIn } from './owner'

let uri: string

beforeEach(async () => {
  await freshDatabase()
  ;({ totpUri: uri } = await createOwner())
})

const old = { 'x-app-version': String(MIN_APP_VERSION - 1) }
const call = (method: string, path: string, headers: Record<string, string>, body?: unknown) =>
  api.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    },
    env,
  )

describe('an app that is too old', () => {
  it('is told to update, with the way to the next version', async () => {
    const { bearer } = await signedIn(uri)
    for (const [method, path] of [
      ['GET', '/api/v1/sessions'],
      ['POST', '/api/v1/devices'],
      ['DELETE', '/api/v1/sessions'],
      ['POST', '/api/auth/sign-in/email'],
    ] as const) {
      const response = await call(method, path, { ...bearer, ...old })
      expect(response.status, path).toBe(426)
      expect(ApiError.parse(await response.json()).error.code).toBe('upgrade_required')
      expect(response.headers.get('link')).toBe(`<${RELEASE_PATH}>; rel="latest-version"`)
    }
    expect((await call('GET', '/api/v1/sessions', bearer)).status).toBe(200)
  })

  it('can still remove its phone and sign out', async () => {
    const phone = await signedIn(uri)
    const headers = { ...phone.bearer, ...old }
    const removed = await call('DELETE', '/api/v1/devices', headers, { fcmToken: 'a' })
    expect(removed.status).toBe(200)
    expect((await phone.request('POST', '/api/auth/sign-out', undefined, old)).status).toBe(200)
    expect((await call('GET', '/api/v1/sessions', phone.bearer)).status).toBe(401)
  })
})

describe('everyone else', () => {
  it.each([
    ['the web, which sends no version', {}],
    ['the oldest app still served', { 'x-app-version': String(MIN_APP_VERSION) }],
    ['a newer app', { 'x-app-version': String(MIN_APP_VERSION + 1) }],
  ] as [string, Record<string, string>][])('is let through: %s', async (_, headers) => {
    const { bearer } = await signedIn(uri)
    expect((await call('GET', '/api/v1/sessions', { ...bearer, ...headers })).status).toBe(200)
  })
})
