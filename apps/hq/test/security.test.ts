import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { ApiError, Ok } from '@badrylabs/contract'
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
    const channels = [{ configured: true, send: async (text: string) => void sent.push(text) }]
    const [due] = await pendingAlerts(env)
    await deliverAlert(env, due as string, new Date('2026-12-29T03:00:00Z'), channels)
    expect(sent).toEqual([expect.stringContaining('Kata sandi hq diganti')])
    expect(await pendingAlerts(env)).toEqual([])
    const listed = await (await mine.request('GET', '/api/v1/alerts')).json()
    expect(listed).toEqual({ open: [], closed: [] })
    await db().delete(schema.settings)
  })
})
