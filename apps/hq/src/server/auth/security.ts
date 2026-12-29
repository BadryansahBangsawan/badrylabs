import { type Ok, PasswordChange } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { and, eq } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import type { z } from 'zod'
import { fail } from '../fail'
import { invalid } from '../routes/reply'
import { createAuth } from './auth'
import { freshTotp } from './fresh-totp'
import type { OwnerEnv } from './guard'
import { type Condition, recordStatements } from './record'
import { countTry, forgetTries } from './tries'

const { account } = schema
const ok: Ok = { ok: true }

async function read<T extends z.ZodType>(c: Context<OwnerEnv>, shape: T) {
  const parsed = shape.safeParse(await c.req.json().catch(() => null))
  return parsed.success
    ? { input: parsed.data as z.infer<T> }
    : { refused: invalid(c, parsed.error) }
}

const hasher = async (c: Context<OwnerEnv>) =>
  (await createAuth(c.env, new URL(c.req.url).origin).$context).password

/** The refusal to return for a password that is not the owner's, or the stored hash. */
async function checkPassword(c: Context<OwnerEnv>, password: string, field: string) {
  const { userId } = c.get('owner')
  const db = createDb(c.env.DB)
  const tries = `password-tries:${userId}`
  const refused = await countTry(db, tries, field)
  if (refused) return { refused }
  const [row] = await db
    .select({ hash: account.password })
    .from(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')))
  const hash = row?.hash
  if (!hash || !(await (await hasher(c)).verify({ hash, password }))) {
    return { refused: fail(403, 'forbidden', 'Kata sandinya salah.', field) }
  }
  await forgetTries(db, tries)
  return { hash }
}

/** One batch is one transaction: the change and what it leaves behind go together. */
function write(c: Context<OwnerEnv>, statements: { sql: string; params: unknown[] }[]) {
  return c.env.DB.batch(statements.map((s) => c.env.DB.prepare(s.sql).bind(...s.params)))
}

/** Keeps the owner's account safe: password, authenticator and recovery codes. */
export const securityRoutes = new Hono<OwnerEnv>()

securityRoutes.use(async (c, next) => {
  await next()
  c.header('cache-control', 'no-store')
})

securityRoutes.post('/password', async (c) => {
  const body = await read(c, PasswordChange)
  if (body.refused) return body.refused
  const { currentPassword, newPassword, totp } = body.input
  const current = await checkPassword(c, currentPassword, 'currentPassword')
  if (current.refused) return current.refused
  const refused = await freshTotp(c, totp)
  if (refused) return refused

  const { userId, sessionId } = c.get('owner')
  const hash = await (await hasher(c)).hash(newPassword)
  // Salted, so this row holds only if the update of this request took.
  const changed: Condition = {
    sql: 'exists (select 1 from account where password = ?)',
    params: [hash],
  }
  const [updated] = await write(c, [
    {
      sql: `update account set password = ?, updated_at = ? where user_id = ? and provider_id = 'credential' and password = ?`,
      params: [hash, Date.now(), userId, current.hash],
    },
    {
      sql: `delete from session where user_id = ? and id != ? and ${changed.sql}`,
      params: [userId, sessionId, ...changed.params],
    },
    {
      // A sign-in that passed the old password, and a half-done new authenticator.
      sql: `delete from verification where ((identifier like '2fa-%' and value = ?) or id = ?) and ${changed.sql}`,
      params: [userId, `totp-pending:${userId}`, ...changed.params],
    },
    ...recordStatements('security.password', changed),
  ])
  if (!updated?.meta.changes) return fail(409, 'conflict', 'Kata sandi baru saja diganti.')
  return c.json(ok)
})
