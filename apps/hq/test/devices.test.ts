import { env } from 'cloudflare:workers'
import { ApiError, Ok } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeEach, describe, expect, it } from 'vitest'
import { api } from '../src/server/api'
import { resetStatements } from '../src/server/auth/owner'
import { backUp, readBackup } from '../src/server/monitor/backup'
import { livePhones } from '../src/server/monitor/phones'
import { freshDatabase, NOW } from './monitor-env'
import { createOwner, ORIGIN, OWNER, signedIn, totp } from './owner'

let uri: string
let userId: string

beforeEach(async () => {
  await freshDatabase()
  ;({ totpUri: uri, userId } = await createOwner())
})

const db = () => createDb(env.DB)
type Phone = Awaited<ReturnType<typeof signedIn>>

const call = (method: string, phone: { bearer: Record<string, string> }, body: unknown) =>
  api.request(
    `${ORIGIN}/api/v1/devices`,
    {
      method,
      headers: { origin: ORIGIN, ...phone.bearer, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    env,
  )

const register = async (phone: Phone, fcmToken: string, appVersion = '1.0.0') => {
  const response = await call('POST', phone, { fcmToken, name: 'Pixel', appVersion })
  expect(Ok.parse(await response.json())).toEqual({ ok: true })
}

const rows = () => db().select().from(schema.devices)
const listed = async () =>
  (await livePhones(db(), new Date())).map((phone) => phone.fcmToken).sort()

describe('a phone that wants push messages', () => {
  it('is one row however often it registers', async () => {
    const phone = await signedIn(uri)
    await register(phone, 'address-1')
    const [first] = await rows()
    await register(phone, 'address-1', '1.0.1')
    expect(await rows()).toMatchObject([{ id: first?.id, appVersion: '1.0.1' }])
  })

  it('loses the old address when it gets a new one', async () => {
    const phone = await signedIn(uri)
    await register(phone, 'address-1')
    await register(phone, 'address-2')
    expect(await listed()).toEqual(['address-2'])
  })

  it('moves with its address to the session that signed in again', async () => {
    const before = await signedIn(uri)
    const after = await signedIn(uri)
    await register(before, 'address-1')
    await register(after, 'address-1')
    expect(await rows()).toHaveLength(1)
    await before.request('POST', '/api/auth/sign-out')
    expect(await listed()).toEqual(['address-1'])
  })

  it('can be removed, also twice', async () => {
    const phone = await signedIn(uri)
    await register(phone, 'address-1')
    for (let i = 0; i < 2; i++) {
      expect((await call('DELETE', phone, { fcmToken: 'address-1' })).status).toBe(200)
    }
    expect(await rows()).toEqual([])
  })

  it('needs a session and a sound body', async () => {
    const stranger = { bearer: {} }
    expect((await call('POST', stranger, { fcmToken: 'a', appVersion: '1' })).status).toBe(401)
    expect((await call('DELETE', stranger, { fcmToken: 'a' })).status).toBe(401)
    const phone = await signedIn(uri)
    const response = await call('POST', phone, { fcmToken: '', appVersion: '1' })
    expect(response.status).toBe(400)
    expect(ApiError.parse(await response.json()).error.field).toBe('fcmToken')
    expect((await call('DELETE', phone, null)).status).toBe(400)
  })
})

describe('signing a session out takes its phone off the list', () => {
  const twoPhones = async () => {
    const phone = await signedIn(uri)
    const other = await signedIn(uri)
    await register(phone, 'address-1')
    await register(other, 'address-2')
    return { phone, other }
  }

  it('one, by itself', async () => {
    const { phone } = await twoPhones()
    await phone.request('POST', '/api/auth/sign-out')
    expect(await listed()).toEqual(['address-2'])
  })

  it('one, from another device', async () => {
    const { other } = await twoPhones()
    const [row] = await db().select().from(schema.devices)
    await other.request('DELETE', `/api/v1/sessions/${row?.sessionId}`)
    expect(await listed()).toEqual(['address-2'])
  })

  it('all', async () => {
    const { phone } = await twoPhones()
    await phone.request('DELETE', '/api/v1/sessions')
    expect(await rows()).toEqual([])
  })

  it('by a password change, for the others', async () => {
    const { phone } = await twoPhones()
    const changed = await phone.request('POST', '/api/v1/security/password', {
      currentPassword: OWNER.password,
      newPassword: 'kata-sandi-baru-untuk-test',
      totp: await totp(uri),
    })
    expect(changed.status).toBe(200)
    expect(await listed()).toEqual(['address-1'])
  })

  it('by a reset of the account', async () => {
    await twoPhones()
    const reset = await resetStatements({ ...OWNER, userId }, env.BETTER_AUTH_SECRET)
    await env.DB.batch(
      reset.statements.map(({ sql, params }) => env.DB.prepare(sql).bind(...params)),
    )
    expect(await rows()).toEqual([])
  })

  it('by running out', async () => {
    await twoPhones()
    const later = new Date(Date.now() + 31 * 86_400_000)
    expect(await livePhones(db(), later)).toEqual([])
  })
})

describe('devices as session data', () => {
  it('stay out of the backup and leave no audit line', async () => {
    const phone = await signedIn(uri)
    await register(phone, 'address-1')
    await call('DELETE', phone, { fcmToken: 'address-1' })
    await register(phone, 'address-1')
    await backUp(env, NOW)
    const backup = await readBackup(env, 'backup/2026-12-29.json.gz')
    expect(backup.tables.map((table) => table.name)).not.toContain('devices')
    expect(JSON.stringify(backup)).not.toContain('address-1')
    expect(await db().select().from(schema.auditLog)).toEqual([])
  })
})
