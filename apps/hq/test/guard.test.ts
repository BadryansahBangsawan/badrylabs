import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { ApiError, endpoints, Ok, SignedInDevices } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { api } from '../src/server/api'
import { createOwner, ORIGIN, signedIn } from './owner'

let owner: Awaited<ReturnType<typeof createOwner>>
const db = () => createDb(env.DB)

const call = (method: string, path: string, headers: Record<string, string> = {}) =>
  api.request(`${ORIGIN}${path}`, { method, headers: { origin: ORIGIN, ...headers } }, env)

const code = async (response: Response) => ApiError.parse(await response.json()).error.code

/**
 * Open on purpose. The check on bbserver has no session, and it reads only a time. A browser
 * reports its errors before anybody signed in, and so does the Android app; those doors are limited,
 * see errors.test.ts. An app that is too old or signed out still gets its next version, which holds
 * nothing private, see android.test.ts.
 */
const OPEN = new Set([
  '/api/heartbeat',
  '/api/errors',
  '/api/errors/android',
  '/api/android/release',
  '/api/android/release/:versionCode{[1-9][0-9]{0,8}}',
])

/** What this app serves and what the contract promises the owner, so neither can be forgotten. */
const ownerRoutes = [
  ...api.routes
    .filter((route) => !route.path.startsWith('/api/auth/') && !OPEN.has(route.path))
    .map((route) => [route.method === 'ALL' ? 'GET' : route.method, route.path]),
  ...Object.values(endpoints)
    .filter((endpoint) => endpoint.auth === 'owner')
    .map((endpoint) => [endpoint.method.toUpperCase(), endpoint.path]),
].map(([method = '', path = '']) => [method, path.replace(/:[^/]+|\{[^}]+\}|\*/g, 'x')])

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
  owner = await createOwner()
})
// Each test starts with no sessions and an unused sign-in limit.
beforeEach(async () => {
  await db().delete(schema.session)
  await db().delete(schema.rateLimit)
})

describe('every /api/v1 route', () => {
  it('has routes to walk, all under /api/v1 or /api/auth', () => {
    expect(ownerRoutes).toContainEqual(['GET', '/api/v1/sessions'])
    expect(ownerRoutes.filter(([, path]) => !path?.startsWith('/api/v1/'))).toEqual([])
  })

  it.each(ownerRoutes)('%s %s is refused without a session', async (method, path) => {
    const forged = { authorization: 'Bearer not.a-token', cookie: 'better-auth.session_token=x.y' }
    for (const headers of [{}, forged] as Record<string, string>[]) {
      const response = await call(method as string, path as string, headers)
      expect(response.status).toBe(401)
      expect(await code(response)).toBe('unauthorized')
    }
  })
})

describe('a signed-in device', () => {
  it('is let in by its cookie on the web and by its token on the phone', async () => {
    const browser = await signedIn(owner.totpUri)
    expect((await browser.request('GET', '/api/v1/sessions')).status).toBe(200)
    expect((await call('GET', '/api/v1/sessions', browser.bearer)).status).toBe(200)
  })

  it('is listed without its token', async () => {
    const phone = await signedIn(owner.totpUri)
    await signedIn(owner.totpUri)
    const response = await call('GET', '/api/v1/sessions', phone.bearer)
    const text = await response.text()
    const { items } = SignedInDevices.parse(JSON.parse(text))
    expect(items.map((item) => item.current).sort()).toEqual([false, true])
    for (const { token } of await db().select().from(schema.session)) {
      expect(text).not.toContain(token)
    }
  })

  it('gets 401 once it is signed out from another device', async () => {
    const phone = await signedIn(owner.totpUri)
    const browser = await signedIn(owner.totpUri)
    const { items } = SignedInDevices.parse(
      await (await call('GET', '/api/v1/sessions', phone.bearer)).json(),
    )
    const id = items.find((item) => item.current)?.id
    const response = await browser.request('DELETE', `/api/v1/sessions/${id}`)
    expect(Ok.parse(await response.json())).toEqual({ ok: true })
    expect((await call('GET', '/api/v1/sessions', phone.bearer)).status).toBe(401)
    expect((await browser.request('GET', '/api/v1/sessions')).status).toBe(200)
    expect((await browser.request('DELETE', `/api/v1/sessions/${id}`)).status).toBe(404)
  })

  it('gets 401 after signing itself out', async () => {
    const phone = await signedIn(owner.totpUri)
    await phone.request('POST', '/api/auth/sign-out')
    expect((await call('GET', '/api/v1/sessions', phone.bearer)).status).toBe(401)
  })

  it('gets 401 after all devices are signed out', async () => {
    const phone = await signedIn(owner.totpUri)
    const browser = await signedIn(owner.totpUri)
    expect((await browser.request('DELETE', '/api/v1/sessions')).status).toBe(200)
    expect((await call('GET', '/api/v1/sessions', phone.bearer)).status).toBe(401)
    expect((await browser.request('GET', '/api/v1/sessions')).status).toBe(401)
    expect(await db().select().from(schema.session)).toHaveLength(0)
  })

  it('cannot be used by another site through the cookie', async () => {
    const browser = await signedIn(owner.totpUri)
    for (const origin of ['https://evil.test', 'https://badrylabs.test', '']) {
      const response = await browser.request('DELETE', '/api/v1/sessions', undefined, { origin })
      expect(response.status, origin).toBe(403)
    }
    expect(await db().select().from(schema.session)).toHaveLength(1)
  })

  it('is refused when the second step is off', async () => {
    const browser = await signedIn(owner.totpUri)
    await db().update(schema.user).set({ twoFactorEnabled: false })
    expect((await browser.request('GET', '/api/v1/sessions')).status).toBe(401)
    await db().update(schema.user).set({ twoFactorEnabled: true })
  })
})

describe('the secret', () => {
  it('must be set, or nobody is let in', async () => {
    for (const secret of [undefined, '', 'short']) {
      const response = await api.request(
        `${ORIGIN}/api/v1/sessions`,
        {},
        { ...env, BETTER_AUTH_SECRET: secret },
      )
      expect(response.status).toBe(500)
    }
  })
})
