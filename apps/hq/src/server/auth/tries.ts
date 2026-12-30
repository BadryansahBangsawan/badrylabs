import { type Db, schema } from '@badrylabs/db'
import { eq, sql } from 'drizzle-orm'
import { fail } from '../fail'

const TRIES = 5
const TRIES_SECONDS = 15 * 60

const { verification } = schema

/**
 * Counts one try of a secret, before it is checked, in one statement, so guesses sent at once
 * are all counted. Answers the refusal to return once there were too many, or null to go on.
 */
export async function countTry(db: Db, key: string, field: string): Promise<Response | null> {
  const now = Date.now()
  const over = sql`${verification.expiresAt} <= ${now}`
  const [counted] = await db
    .insert(verification)
    .values({
      id: key,
      identifier: key,
      value: '1',
      expiresAt: new Date(now + TRIES_SECONDS * 1000),
    })
    .onConflictDoUpdate({
      target: verification.id,
      set: {
        value: sql`case when ${over} then 1 else ${verification.value} + 1 end`,
        expiresAt: sql`case when ${over} then ${now + TRIES_SECONDS * 1000} else ${verification.expiresAt} end`,
      },
    })
    .returning({ value: verification.value, expiresAt: verification.expiresAt })
  if (counted && Number(counted.value) <= TRIES) return null
  const wait = Math.ceil(((counted?.expiresAt.getTime() ?? now) - now) / 1000)
  return fail(429, 'rate_limited', 'Terlalu sering. Coba lagi nanti.', field, {
    'retry-after': String(Math.max(wait, 1)),
  })
}

/** After a right one, counting starts anew. */
export const forgetTries = (db: Db, key: string) =>
  db.delete(verification).where(eq(verification.id, key))
