import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import {
  ApiError,
  AuthenticatorSetup,
  Ok,
  RecoveryCodes,
  SecurityStatus,
} from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { deliverAlert, pendingAlerts } from '../src/server/monitor/deliver'
import { client, createOwner, OWNER, signedIn, totp } from './owner'

let owner: Awaited<ReturnType<typeof createOwner>>
const db = () => createDb(env.DB)
const error = async (response: Response) => ApiError.parse(await response.json()).error
const wrong = async (uri = owner.totpUri) => ((await totp(uri)) === '000000' ? '111111' : '000000')

const NEW_PASSWORD = 'kata-sandi-baru-sekali'
const WRONG_PASSWORD = 'bukan-kata-sandinya'

beforeAll(() => applyD1Migrations(env.DB, env.TEST_MIGRATIONS))
// Every test has its own owner, so a change in one is unknown to the next.
beforeEach(async () => {
  await db().delete(schema.user)
  await db().delete(schema.verification)
  await db().delete(schema.rateLimit)
  await db().delete(schema.auditLog)
  await db().delete(schema.alerts)
  owner = await createOwner()
})

const signsIn = async (password: string) => (await client().password(password)).status === 200

/** Each change leaves a line for Riwayat and a message that is due, neither with a secret. */
async function recorded(action: string, ...secrets: string[]) {
  const audit = await db().select().from(schema.auditLog)
  const alerts = await db().select().from(schema.alerts)
  expect(audit).toContainEqual(expect.objectContaining({ actor: 'owner', action, result: 'ok' }))
  expect(alerts).toContainEqual(
    expect.objectContaining({ kind: 'security', key: action, sentAt: null }),
  )
  const written = JSON.stringify([audit, alerts])
  for (const secret of [OWNER.password, ...secrets]) expect(written).not.toContain(secret)
}

async function nothingRecorded() {
  expect(await db().select().from(schema.auditLog)).toEqual([])
  expect(await db().select().from(schema.alerts)).toEqual([])
}

describe('changing the password', () => {
  const change = async (
    device: Awaited<ReturnType<typeof signedIn>>,
    body: Record<string, unknown> = {},
  ) =>
    device.request('POST', '/api/v1/security/password', {
      currentPassword: OWNER.password,
      newPassword: NEW_PASSWORD,
      totp: await totp(owner.totpUri),
      ...body,
    })

  it('replaces it and ends every other session', async () => {
    const other = await signedIn(owner.totpUri)
    const mine = await signedIn(owner.totpUri)
    const response = await change(mine)
    expect(response.status).toBe(200)
    expect(Ok.parse(await response.json())).toEqual({ ok: true })
    expect((await mine.request('GET', '/api/v1/sessions')).status).toBe(200)
    expect((await other.request('GET', '/api/v1/sessions')).status).toBe(401)
    expect(await signsIn(OWNER.password)).toBe(false)
    expect(await signsIn(NEW_PASSWORD)).toBe(true)
    await recorded('security.password', NEW_PASSWORD)
  })

  it('also ends a sign-in that waits for its code', async () => {
    const half = client()
    await half.password()
    await change(await signedIn(owner.totpUri))
    expect((await half.code(await totp(owner.totpUri))).status).toBe(401)
  })

  it.each([
    ['a wrong current password', { currentPassword: WRONG_PASSWORD }, 403, 'currentPassword'],
    ['a new password of 11 characters', { newPassword: '12345678901' }, 400, 'newPassword'],
    ['no code', { totp: undefined }, 400, 'totp'],
  ])('refuses %s and changes nothing', async (_, body, status, field) => {
    const mine = await signedIn(owner.totpUri)
    const response = await change(mine, body)
    expect(response.status).toBe(status)
    expect((await error(response)).field).toBe(field)
    expect(await signsIn(OWNER.password)).toBe(true)
    await nothingRecorded()
  })

  it('refuses a wrong code', async () => {
    const mine = await signedIn(owner.totpUri)
    const response = await change(mine, { totp: await wrong() })
    expect(response.status).toBe(403)
    expect(await error(response)).toMatchObject({ code: 'totp_required', field: 'totp' })
    expect(await signsIn(OWNER.password)).toBe(true)
    await nothingRecorded()
  })

  it('counts password guesses sent at once, then refuses the right one too', async () => {
    const mine = await signedIn(owner.totpUri)
    const tries = await Promise.all(
      Array.from({ length: 8 }, () => change(mine, { currentPassword: WRONG_PASSWORD })),
    )
    expect(tries.map((response) => response.status).sort()).toEqual([
      403, 403, 403, 403, 403, 429, 429, 429,
    ])
    const right = await change(mine)
    expect(right.status).toBe(429)
    expect(Number(right.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(await signsIn(OWNER.password)).toBe(true)
  })
})

describe('the message about a change', () => {
  it('is sent once, also in quiet hours, and is not listed among the alerts', async () => {
    const mine = await signedIn(owner.totpUri)
    await mine.request('POST', '/api/v1/security/password', {
      currentPassword: OWNER.password,
      newPassword: NEW_PASSWORD,
      totp: await totp(owner.totpUri),
    })
    await db()
      .insert(schema.settings)
      .values({
        key: 'notifications',
        value: { quietHours: { from: '00:00', to: '23:59' } },
        updatedAt: new Date(),
      })
    const sent: string[] = []
    const channels = (['telegram', 'push'] as const).map((name) => ({
      name,
      configured: true,
      send: async (text: string) => void sent.push(`${name}: ${text}`),
    }))
    const [due] = await pendingAlerts(env)
    await deliverAlert(env, due as string, new Date('2026-12-29T03:00:00Z'), channels)
    expect(sent).toEqual([
      expect.stringMatching(/^telegram: .*Kata sandi hq diganti/),
      expect.stringMatching(/^push: .*Kata sandi hq diganti/),
    ])
    expect(await pendingAlerts(env)).toEqual([])
    const listed = await (await mine.request('GET', '/api/v1/alerts')).json()
    expect(listed).toEqual({ open: [], closed: [] })
    await db().delete(schema.settings)
  })
})

const START = '/api/v1/security/authenticator'
const CONFIRM = '/api/v1/security/authenticator/verify'

describe('a new authenticator', () => {
  const start = async (
    device: Awaited<ReturnType<typeof signedIn>>,
    body: Record<string, unknown> = {},
  ) =>
    device.request('POST', START, {
      password: OWNER.password,
      ...(!('recoveryCode' in body) && { totp: await totp(owner.totpUri) }),
      ...body,
    })
  const newUri = async (response: Response) =>
    AuthenticatorSetup.parse(await response.json()).totpUri

  /** Signs in with a code of this authenticator, from a new browser. */
  async function codeSignsIn(uri: string) {
    const browser = client()
    await browser.password()
    return (await browser.code(await totp(uri))).status === 200
  }
  async function recoverySignsIn(code: string) {
    const browser = client()
    await browser.password()
    return (await browser.recover(code)).status === 200
  }

  it('replaces the old one only once a code of it is confirmed', async () => {
    const mine = await signedIn(owner.totpUri)
    const response = await start(mine)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const uri = await newUri(response)
    expect(uri).toMatch(/^otpauth:\/\/totp\/badry\.labs:owner%40contoh\.id\?/)
    expect(await codeSignsIn(owner.totpUri)).toBe(true)
    expect(await codeSignsIn(uri)).toBe(false)

    const confirmed = await mine.request('POST', CONFIRM, { totp: await totp(uri) })
    expect(confirmed.status).toBe(200)
    const { recoveryCodes } = RecoveryCodes.parse(await confirmed.json())
    expect(recoveryCodes).toHaveLength(10)
    await db().delete(schema.rateLimit)
    expect(await codeSignsIn(owner.totpUri)).toBe(false)
    expect(await codeSignsIn(uri)).toBe(true)
    expect(await recoverySignsIn(owner.recoveryCodes[0] as string)).toBe(false)
    expect(await recoverySignsIn(recoveryCodes[0] as string)).toBe(true)
    const secret = new URL(uri).searchParams.get('secret') as string
    await recorded('security.authenticator.start', secret)
    await recorded('security.authenticator', secret, ...recoveryCodes)
  })

  it('starts with a recovery code when the phone is gone, using it up', async () => {
    const mine = await signedIn(owner.totpUri)
    const [code = ''] = owner.recoveryCodes
    const response = await start(mine, { recoveryCode: code })
    expect(response.status).toBe(200)
    const uri = await newUri(response)
    expect((await start(mine, { recoveryCode: code })).status).toBe(403)
    expect(await recoverySignsIn(code)).toBe(false)
    expect((await mine.request('POST', CONFIRM, { totp: await totp(uri) })).status).toBe(200)
  })

  it('takes a recovery code once, also twice at once', async () => {
    const mine = await signedIn(owner.totpUri)
    const [recoveryCode] = owner.recoveryCodes
    const both = await Promise.all([start(mine, { recoveryCode }), start(mine, { recoveryCode })])
    expect(both.map((response) => response.status).sort()).toEqual([200, 403])
  })

  it.each([
    ['a wrong password', { password: WRONG_PASSWORD }, 403, 'password'],
    ['a wrong recovery code', { recoveryCode: 'salah-salah' }, 403, 'recoveryCode'],
    ['neither code', { totp: undefined }, 400, 'totp'],
    ['both codes', { totp: '123456', recoveryCode: 'aaaaa-bbbbb' }, 400, 'totp'],
  ])('does not start with %s', async (_, body, status, field) => {
    const mine = await signedIn(owner.totpUri)
    const response = await start(mine, body)
    expect(response.status).toBe(status)
    expect((await error(response)).field).toBe(field)
    await nothingRecorded()
    expect((await mine.request('POST', CONFIRM, { totp: '123456' })).status).toBe(409)
  })

  it('does not start with a wrong code', async () => {
    const mine = await signedIn(owner.totpUri)
    const response = await start(mine, { totp: await wrong() })
    expect(await error(response)).toMatchObject({ code: 'totp_required', field: 'totp' })
    await nothingRecorded()
  })

  it('does not confirm a wrong code, and stops after five', async () => {
    const mine = await signedIn(owner.totpUri)
    const uri = await newUri(await start(mine))
    const guess = await wrong(uri)
    const tries = await Promise.all(
      Array.from({ length: 8 }, () => mine.request('POST', CONFIRM, { totp: guess })),
    )
    expect(tries.map((response) => response.status).sort()).toEqual([
      403, 403, 403, 403, 403, 429, 429, 429,
    ])
    expect((await mine.request('POST', CONFIRM, { totp: await totp(uri) })).status).toBe(429)
    await db().delete(schema.rateLimit)
    expect(await codeSignsIn(owner.totpUri)).toBe(true)
  })

  it('forgets an unconfirmed one after ten minutes', async () => {
    const mine = await signedIn(owner.totpUri)
    const before = Date.now()
    const uri = await newUri(await start(mine))
    const rows = await db().select().from(schema.verification)
    const pending = rows.find((row) => row.identifier.startsWith('totp-pending:'))
    const minutes = ((pending?.expiresAt.getTime() ?? 0) - before) / 60_000
    expect(minutes).toBeGreaterThan(9.9)
    expect(minutes).toBeLessThan(10.1)
    await db()
      .update(schema.verification)
      .set({ expiresAt: new Date(before) })
    const response = await mine.request('POST', CONFIRM, { totp: await totp(uri) })
    expect(response.status).toBe(409)
    expect((await error(response)).code).toBe('conflict')
    expect(await codeSignsIn(owner.totpUri)).toBe(true)
  })

  it('is confirmed once, also twice at once', async () => {
    const mine = await signedIn(owner.totpUri)
    const uri = await newUri(await start(mine))
    const code = await totp(uri)
    const both = await Promise.all([
      mine.request('POST', CONFIRM, { totp: code }),
      mine.request('POST', CONFIRM, { totp: code }),
    ])
    expect(both.map((response) => response.status).sort()).toEqual([200, 409])
    const lines = await db().select().from(schema.auditLog)
    expect(lines.filter((line) => line.action === 'security.authenticator')).toHaveLength(1)
  })
})

describe('new recovery codes', () => {
  const create = async (
    device: Awaited<ReturnType<typeof signedIn>>,
    body: Record<string, unknown> = {},
  ) =>
    device.request('POST', '/api/v1/security/recovery-codes', {
      password: OWNER.password,
      totp: await totp(owner.totpUri),
      ...body,
    })
  const status = async (device: Awaited<ReturnType<typeof signedIn>>) =>
    SecurityStatus.strict().parse(await (await device.request('GET', '/api/v1/security')).json())

  it('answers them once and ends the old ones', async () => {
    const mine = await signedIn(owner.totpUri)
    const response = await create(mine)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const { recoveryCodes } = RecoveryCodes.parse(await response.json())
    expect(new Set(recoveryCodes).size).toBe(10)
    const browser = client()
    await browser.password()
    expect((await browser.recover(owner.recoveryCodes[0] as string)).status).toBe(401)
    expect((await browser.recover(recoveryCodes[0] as string)).status).toBe(200)
    await recorded('security.recoveryCodes', ...recoveryCodes)
  })

  it.each([
    ['a wrong password', { password: WRONG_PASSWORD }, 403, 'password'],
    ['a code that is not six digits', { totp: '12345x' }, 400, 'totp'],
  ])('refuses %s and keeps the old ones', async (_, body, expected, field) => {
    const mine = await signedIn(owner.totpUri)
    const response = await create(mine, body)
    expect(response.status).toBe(expected)
    expect((await error(response)).field).toBe(field)
    await nothingRecorded()
    expect((await status(mine)).recoveryCodesLeft).toBe(10)
  })

  it('refuses a code of another moment', async () => {
    const mine = await signedIn(owner.totpUri)
    const response = await create(mine, { totp: await wrong() })
    expect((await error(response)).code).toBe('totp_required')
    await nothingRecorded()
  })

  it('are counted, never shown, by the account status', async () => {
    const mine = await signedIn(owner.totpUri)
    expect(await status(mine)).toEqual({ totpEnabled: true, recoveryCodesLeft: 10 })
    const browser = client()
    await browser.password()
    await browser.recover(owner.recoveryCodes[0] as string)
    expect(await status(mine)).toEqual({ totpEnabled: true, recoveryCodesLeft: 9 })
  })
})
