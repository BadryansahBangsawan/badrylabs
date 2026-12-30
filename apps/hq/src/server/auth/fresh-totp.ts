import { createDb, schema } from '@badrylabs/db'
import { APIError } from 'better-auth/api'
import { sql } from 'drizzle-orm'
import type { Context } from 'hono'
import { fail } from '../fail'
import { createAuth } from './auth'
import type { OwnerEnv } from './guard'
import { countTry, forgetTries } from './tries'

/** Longer than the library accepts one code. */
const CODE_SECONDS = 2 * 60

const { verification } = schema

const wrong = () => fail(403, 'totp_required', 'Kodenya salah atau sudah lewat.', 'totp')

/**
 * The guard of every destructive action, after `requireOwner`: a code from the authenticator
 * app of this moment, used once. Answers the refusal to return, or null to go on.
 */
export async function freshTotp(c: Context<OwnerEnv>, code: unknown): Promise<Response | null> {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return wrong()
  const { userId } = c.get('owner')
  const db = createDb(c.env.DB)
  const now = Date.now()

  const tries = `totp-tries:${userId}`
  const refused = await countTry(db, tries, 'totp')
  if (refused) return refused

  const auth = createAuth(c.env, new URL(c.req.url).origin)
  try {
    await auth.api.verifyTOTP({ body: { code }, headers: c.req.raw.headers })
  } catch (error) {
    // Only the library's refusal of the code; a broken database stays a server error.
    if (error instanceof APIError) return wrong()
    throw error
  }

  const used = `totp-used:${userId}:${code}`
  await db
    .delete(verification)
    .where(sql`${verification.id} = ${used} and ${verification.expiresAt} <= ${now}`)
  const claimed = await db
    .insert(verification)
    .values({
      id: used,
      identifier: used,
      value: '1',
      expiresAt: new Date(now + CODE_SECONDS * 1000),
    })
    .onConflictDoNothing()
    .returning({ id: verification.id })
  if (claimed.length === 0) return wrong()

  await forgetTries(db, tries)
  return null
}
