import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { ActionRequest, ApiError } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { Hono } from 'hono'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { freshTotp } from '../src/server/auth/fresh-totp'
import { type OwnerEnv, requireOwner } from '../src/server/auth/guard'
import { createOwner, ORIGIN, signedIn, totp } from './owner'

let owner: Awaited<ReturnType<typeof createOwner>>
let done = 0

/** A destructive route as the later milestones write one. */
const app = new Hono<OwnerEnv>().use('*', requireOwner).post('/destroy', async (c) => {
  const { totp: code } = await c.req.json<{ totp?: unknown }>()
  const refused = await freshTotp(c, code)
  if (refused) return refused
  done++
  return c.json({ ok: true })
})

const destroy = (headers: Record<string, string>, code: unknown) =>
  app.request(
    `${ORIGIN}/destroy`,
    { method: 'POST', headers, body: JSON.stringify({ totp: code }) },
    env,
  )

const error = async (response: Response) => ApiError.parse(await response.json()).error
const wrong = async () => ((await totp(owner.totpUri)) === '000000' ? '111111' : '000000')

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
  owner = await createOwner()
})
beforeEach(async () => {
  done = 0
  await createDb(env.DB).delete(schema.verification)
  await createDb(env.DB).delete(schema.rateLimit)
})

describe('a destructive action', () => {
  it('runs with the code of this moment, in the shape the contract sends', async () => {
    const { bearer } = await signedIn(owner.totpUri)
    const code = await totp(owner.totpUri)
    const action = { action: 'organization.freeze', organizationId: 'org_1' }
    expect(ActionRequest.safeParse({ action, totp: code }).success).toBe(true)
    expect((await destroy(bearer, code)).status).toBe(200)
    expect(done).toBe(1)
  })

  it('takes a code once, also twice at once', async () => {
    const { bearer } = await signedIn(owner.totpUri)
    const code = await totp(owner.totpUri)
    const both = await Promise.all([destroy(bearer, code), destroy(bearer, code)])
    expect(both.map((response) => response.status).sort()).toEqual([200, 403])
    expect((await destroy(bearer, code)).status).toBe(403)
    expect(done).toBe(1)
  })

  it('does not run without a right code, even when signed in', async () => {
    const { bearer } = await signedIn(owner.totpUri)
    for (const code of [undefined, '', '12345', await wrong()]) {
      const response = await destroy(bearer, code)
      expect(response.status).toBe(403)
      expect(await error(response)).toMatchObject({ code: 'totp_required', field: 'totp' })
    }
    expect(done).toBe(0)
  })

  it('stops guessing after five tries, also tries sent at once', async () => {
    const { bearer } = await signedIn(owner.totpUri)
    const guess = await wrong()
    const tries = await Promise.all(Array.from({ length: 8 }, () => destroy(bearer, guess)))
    expect(tries.map((response) => response.status).sort()).toEqual([
      403, 403, 403, 403, 403, 429, 429, 429,
    ])
    const right = await destroy(bearer, await totp(owner.totpUri))
    expect(right.status).toBe(429)
    expect(Number(right.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(done).toBe(0)
  })

  it('counts anew after a right code', async () => {
    const { bearer } = await signedIn(owner.totpUri)
    const guess = await wrong()
    for (const _ of [1, 2, 3, 4]) await destroy(bearer, guess)
    expect((await destroy(bearer, await totp(owner.totpUri))).status).toBe(200)
    expect((await destroy(bearer, guess)).status).toBe(403)
  })
})
