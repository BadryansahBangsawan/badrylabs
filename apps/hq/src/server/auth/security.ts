import {
  AuthenticatorCheck,
  type AuthenticatorSetup,
  AuthenticatorStart,
  type Ok,
  PasswordChange,
  PasswordCheck,
  type RecoveryCodes,
  type SecurityStatus,
} from '@badrylabs/contract'
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, eq, gt } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import type { z } from 'zod'
import { fail } from '../fail'
import { invalid } from '../routes/reply'
import { createAuth } from './auth'
import { freshTotp } from './fresh-totp'
import type { OwnerEnv } from './guard'
import { type Condition, recordStatements } from './record'
import {
  isCode,
  newRecoveryCodes,
  newSecret,
  open,
  openCodes,
  seal,
  sealCodes,
  totpUri,
} from './second-step'
import { countTry, forgetTries } from './tries'

const { account, twoFactor, user, verification } = schema
/** How long a new authenticator waits for its first code. */
const PENDING_SECONDS = 10 * 60
const ok: Ok = { ok: true }

async function read<T extends z.ZodType>(c: Context<OwnerEnv>, shape: T) {
  const parsed = shape.safeParse(await c.req.json().catch(() => null))
  return parsed.success
    ? { input: parsed.data as z.infer<T> }
    : { refused: invalid(c, parsed.error) }
}

const library = (c: Context<OwnerEnv>) => createAuth(c.env, new URL(c.req.url).origin).$context
const hasher = async (c: Context<OwnerEnv>) => (await library(c)).password
const secretKey = async (c: Context<OwnerEnv>) => (await library(c)).secretConfig

/** Spends one recovery code, or answers the refusal to return. */
async function spendRecoveryCode(c: Context<OwnerEnv>, code: string) {
  const { userId } = c.get('owner')
  const db = createDb(c.env.DB)
  // The same counter as the fresh code, which this stands in for.
  const tries = `totp-tries:${userId}`
  const refused = await countTry(db, tries, 'recoveryCode')
  if (refused) return refused
  const wrong = () => fail(403, 'forbidden', 'Kode pemulihannya salah.', 'recoveryCode')

  const [row] = await db.select().from(twoFactor).where(eq(twoFactor.userId, userId))
  const key = await secretKey(c)
  const codes = row ? await openCodes(key, row.backupCodes) : []
  if (!row || !codes.includes(code)) return wrong()
  // Only if nobody spent one meanwhile.
  const spent = await db
    .update(twoFactor)
    .set({
      backupCodes: await sealCodes(
        key,
        codes.filter((other) => other !== code),
      ),
    })
    .where(and(eq(twoFactor.id, row.id), eq(twoFactor.backupCodes, row.backupCodes)))
    .returning({ id: twoFactor.id })
  if (spent.length === 0) return wrong()
  await forgetTries(db, tries)
  return null
}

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

export const secondStepRow = (db: Db, userId: string) =>
  db
    .select({ enabled: user.twoFactorEnabled, sealed: twoFactor.backupCodes })
    .from(user)
    .innerJoin(twoFactor, eq(twoFactor.userId, user.id))
    .where(eq(user.id, userId))

/** Only counts the recovery codes; none of them leaves the server. */
export async function securityStatus(
  c: Context<OwnerEnv>,
  row: { enabled: boolean | null; sealed: string } | undefined,
): Promise<SecurityStatus> {
  return {
    totpEnabled: Boolean(row?.enabled),
    recoveryCodesLeft: row ? (await openCodes(await secretKey(c), row.sealed)).length : 0,
  }
}

/** Keeps the owner's account safe: password, authenticator and recovery codes. */
export const securityRoutes = new Hono<OwnerEnv>()

securityRoutes.use(async (c, next) => {
  await next()
  c.header('cache-control', 'no-store')
})

securityRoutes.get('/', async (c) => {
  const [row] = await secondStepRow(createDb(c.env.DB), c.get('owner').userId)
  return c.json(await securityStatus(c, row))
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

securityRoutes.post('/authenticator', async (c) => {
  const body = await read(c, AuthenticatorStart)
  if (body.refused) return body.refused
  const { password, totp, recoveryCode } = body.input
  const current = await checkPassword(c, password, 'password')
  if (current.refused) return current.refused
  const refused =
    recoveryCode === undefined ? await freshTotp(c, totp) : await spendRecoveryCode(c, recoveryCode)
  if (refused) return refused

  const { userId } = c.get('owner')
  const secret = newSecret()
  const sealed = await seal(await secretKey(c), secret)
  const id = `totp-pending:${userId}`
  const now = Date.now()
  await write(c, [
    {
      sql: `insert into verification (id, identifier, value, expires_at, created_at, updated_at) values (?, ?, ?, ?, ?, ?)
        on conflict (id) do update set value = excluded.value, expires_at = excluded.expires_at, updated_at = excluded.updated_at`,
      params: [id, id, sealed, now + PENDING_SECONDS * 1000, now, now],
    },
    ...recordStatements('security.authenticator.start', { sql: '1', params: [] }, now),
  ])
  const [owner] = await createDb(c.env.DB)
    .select({ email: user.email })
    .from(user)
    .where(eq(user.id, userId))
  return c.json({ totpUri: totpUri(secret, owner?.email ?? '') } satisfies AuthenticatorSetup)
})

securityRoutes.post('/authenticator/verify', async (c) => {
  const body = await read(c, AuthenticatorCheck)
  if (body.refused) return body.refused
  const { userId } = c.get('owner')
  const db = createDb(c.env.DB)
  const tries = `setup-tries:${userId}`
  const limited = await countTry(db, tries, 'totp')
  if (limited) return limited

  const expired = () => fail(409, 'conflict', 'Penyiapan sudah kedaluwarsa. Mulai lagi.')
  const id = `totp-pending:${userId}`
  const [pending] = await db
    .select({ value: verification.value })
    .from(verification)
    .where(and(eq(verification.id, id), gt(verification.expiresAt, new Date())))
  if (!pending) return expired()
  const key = await secretKey(c)
  if (!(await isCode(await open(key, pending.value), body.input.totp))) {
    return fail(403, 'totp_required', 'Kodenya salah atau sudah lewat.', 'totp')
  }

  const recoveryCodes = newRecoveryCodes()
  const sealed = await sealCodes(key, recoveryCodes)
  // Encrypted anew each time, so this row holds only if the update of this request took.
  const changed: Condition = {
    sql: 'exists (select 1 from two_factor where backup_codes = ?)',
    params: [sealed],
  }
  const [updated] = await write(c, [
    {
      sql: `update two_factor set secret = ?, backup_codes = ?, verified = 1, failed_verification_count = 0, locked_until = null
        where user_id = ? and exists (select 1 from verification where id = ? and value = ?)`,
      params: [pending.value, sealed, userId, id, pending.value],
    },
    {
      sql: 'delete from verification where id = ? and value = ?',
      params: [id, pending.value],
    },
    ...recordStatements('security.authenticator', changed),
  ])
  if (!updated?.meta.changes) return expired()
  await forgetTries(db, tries)
  return c.json({ recoveryCodes } satisfies RecoveryCodes)
})

securityRoutes.post('/recovery-codes', async (c) => {
  const body = await read(c, PasswordCheck)
  if (body.refused) return body.refused
  const current = await checkPassword(c, body.input.password, 'password')
  if (current.refused) return current.refused
  const refused = await freshTotp(c, body.input.totp)
  if (refused) return refused

  const recoveryCodes = newRecoveryCodes()
  const sealed = await sealCodes(await secretKey(c), recoveryCodes)
  const changed: Condition = {
    sql: 'exists (select 1 from two_factor where backup_codes = ?)',
    params: [sealed],
  }
  await write(c, [
    {
      sql: 'update two_factor set backup_codes = ? where user_id = ?',
      params: [sealed, c.get('owner').userId],
    },
    ...recordStatements('security.recoveryCodes', changed),
  ])
  return c.json({ recoveryCodes } satisfies RecoveryCodes)
})
