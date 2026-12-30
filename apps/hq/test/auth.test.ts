import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { ApiError } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, describe, expect, it } from 'vitest'
import { createAuth } from '../src/server/auth/auth'
import { client, createOwner, ORIGIN, OWNER, signedIn, totp } from './owner'

let owner: Awaited<ReturnType<typeof createOwner>>
const db = () => createDb(env.DB)
const error = async (response: Response) => ApiError.parse(await response.json()).error

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
  owner = await createOwner()
})

describe('one owner', () => {
  it('is not joined by a second account from the script', async () => {
    await createOwner({ ...OWNER, email: 'lain@contoh.id' })
    expect(await db().select().from(schema.user)).toMatchObject([{ email: OWNER.email }])
    expect(await db().select().from(schema.account)).toHaveLength(1)
    expect(await db().select().from(schema.twoFactor)).toHaveLength(1)
  })

  it('is not joined by a second account from outside or from code', async () => {
    const account = { email: 'lain@contoh.id', name: 'Lain', password: OWNER.password }
    const response = await client().request('POST', '/api/auth/sign-up/email', account)
    expect(response.status).toBe(404)
    await expect(createAuth(env, ORIGIN).api.signUpEmail({ body: account })).rejects.toThrow()
    expect(await db().select().from(schema.user)).toHaveLength(1)
  })

  it('refuses a password shorter than 12 characters', async () => {
    await expect(createOwner({ ...OWNER, password: 'pendek' })).rejects.toThrow()
  })
})

describe('sign-in', () => {
  it('needs the password and then a code', async () => {
    const browser = client()
    const first = await browser.password()
    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ twoFactorRedirect: true })
    expect(first.headers.get('set-auth-token')).toBeNull()
    expect(await db().select().from(schema.session)).toHaveLength(0)

    const second = await browser.code(await totp(owner.totpUri))
    expect(second.status).toBe(200)
    expect(second.headers.getSetCookie().join()).toMatch(/session_token=.+HttpOnly/i)
    expect(second.headers.get('set-auth-token')).toBeTruthy()
    expect(await db().select().from(schema.session)).toHaveLength(1)
  })

  it('answers a wrong password and an unknown email the same way', async () => {
    const wrong = await client().password('salah-salah-salah')
    const unknown = await client().password(OWNER.password, 'siapa@contoh.id')
    expect([wrong.status, unknown.status]).toEqual([401, 401])
    expect(await error(wrong)).toEqual(await error(unknown))
  })

  it('refuses a wrong code', async () => {
    const browser = client()
    await browser.password()
    const right = await totp(owner.totpUri)
    const response = await browser.code(right === '000000' ? '111111' : '000000')
    expect(response.status).toBe(401)
    expect(await error(response)).toMatchObject({ code: 'unauthorized', field: 'code' })
  })

  it('takes each recovery code once, also twice at once', async () => {
    const [code = '', other = ''] = owner.recoveryCodes
    const browser = client()
    await browser.password()
    expect((await browser.recover(code)).status).toBe(200)

    const again = client()
    await again.password()
    expect((await again.recover(code)).status).toBe(401)

    const [a, b] = [client(), client()]
    await a.password()
    await b.password()
    const both = await Promise.all([a.recover(other), b.recover(other)])
    expect(both.filter((response) => response.status === 200)).toHaveLength(1)
  })

  it('never remembers a browser past the code', async () => {
    const browser = client()
    await browser.password()
    await browser.request('POST', '/api/auth/two-factor/verify-totp', {
      code: await totp(owner.totpUri),
      trustDevice: true,
    })
    browser.jar.forEach((_, name) => {
      if (name.includes('session')) browser.jar.delete(name)
    })
    expect(await (await browser.password()).json()).toMatchObject({ twoFactorRedirect: true })
  })

  it('stops the fourth password try within ten seconds', async () => {
    const browser = client()
    for (const _ of [1, 2, 3])
      expect((await browser.password('salah-salah-salah')).status).toBe(401)
    const fourth = await browser.password()
    expect(fourth.status).toBe(429)
    expect(Number(fourth.headers.get('retry-after'))).toBeGreaterThan(0)
    expect((await error(fourth)).code).toBe('rate_limited')
  })

  it('stops the fourth code try within ten seconds', async () => {
    const browser = client()
    await browser.password()
    for (const code of ['000000', '000001', '000002']) await browser.code(code)
    expect((await browser.code(await totp(owner.totpUri))).status).toBe(429)
  })

  it('does not check codes for someone who is already signed in', async () => {
    const browser = await signedIn(owner.totpUri)
    expect((await browser.code(await totp(owner.totpUri))).status).toBe(400)
  })

  it('serves nothing else of the sign-in library', async () => {
    const browser = await signedIn(owner.totpUri)
    for (const path of ['list-sessions', 'change-password', 'two-factor/disable', 'update-user']) {
      expect((await browser.request('POST', `/api/auth/${path}`, {})).status, path).toBe(404)
    }
    expect((await browser.request('GET', '/api/auth/get-session')).status).toBe(404)
  })
})
