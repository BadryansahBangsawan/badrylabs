import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, describe, expect, it } from 'vitest'
import { resetStatements } from '../src/server/auth/owner'
import { client, createOwner, OWNER, signedIn, totp } from './owner'

const db = () => createDb(env.DB)
const PASSWORD = 'kata-sandi-setelah-reset'

beforeAll(() => applyD1Migrations(env.DB, env.TEST_MIGRATIONS))

describe('resetting the owner', () => {
  let old: Awaited<ReturnType<typeof createOwner>>
  let next: Awaited<ReturnType<typeof resetStatements>>

  it('gives a new way in, ends every session and keeps every other row', async () => {
    old = await createOwner()
    const device = await signedIn(old.totpUri)
    await db()
      .insert(schema.settings)
      .values({ key: 'contacts', value: { instagram: 'badry.labs' }, updatedAt: new Date() })
    await db().insert(schema.auditLog).values({
      id: 'earlier',
      at: new Date(),
      actor: 'owner',
      action: 'settings.save',
      result: 'ok',
    })
    // Locked out after too many wrong codes.
    await db()
      .update(schema.twoFactor)
      .set({ failedVerificationCount: 10, lockedUntil: new Date(Date.now() + 900_000) })
    const [before] = await db().select().from(schema.user)

    next = await resetStatements(
      { userId: old.userId, email: OWNER.email, name: OWNER.name, password: PASSWORD },
      env.BETTER_AUTH_SECRET,
    )
    await env.DB.batch(next.statements.map((s) => env.DB.prepare(s.sql).bind(...s.params)))

    expect((await device.request('GET', '/api/v1/sessions')).status).toBe(401)
    expect(await db().select().from(schema.session)).toEqual([])
    expect((await client().password()).status).toBe(401)

    await db().delete(schema.rateLimit)
    const browser = client()
    expect((await browser.password(PASSWORD)).status).toBe(200)
    expect((await browser.code(await totp(next.totpUri))).status).toBe(200)

    expect(await db().select().from(schema.user)).toMatchObject([
      { id: before?.id, email: OWNER.email, name: OWNER.name },
    ])
    expect(await db().select().from(schema.account)).toHaveLength(1)
    expect(await db().select().from(schema.twoFactor)).toHaveLength(1)
    expect(await db().select().from(schema.settings)).toHaveLength(1)
    const audit = await db().select().from(schema.auditLog)
    expect(audit.map((row) => row.action).sort()).toEqual(['security.reset', 'settings.save'])
    const alerts = await db().select().from(schema.alerts)
    expect(alerts).toMatchObject([{ kind: 'security', key: 'security.reset', sentAt: null }])
    const written = JSON.stringify([audit, alerts])
    for (const secret of [PASSWORD, ...next.recoveryCodes]) expect(written).not.toContain(secret)
  })

  it('takes a new recovery code and no old one', async () => {
    await db().delete(schema.rateLimit)
    const other = client()
    await other.password(PASSWORD)
    expect((await other.recover(old.recoveryCodes[0] as string)).status).toBe(401)
    expect((await other.recover(next.recoveryCodes[0] as string)).status).toBe(200)
  })
})
