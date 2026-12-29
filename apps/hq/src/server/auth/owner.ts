/**
 * The rows of the one owner. The library itself builds them in memory, so hashes and encrypted
 * values are exactly what sign-in expects, while the Worker never has sign-up open.
 */
import { schema } from '@badrylabs/db'
import { betterAuth } from 'better-auth'
import { memoryAdapter } from 'better-auth/adapters/memory'
import { twoFactor } from 'better-auth/plugins'
import { getTableColumns, getTableName, type Table } from 'drizzle-orm'
import { PASSWORD_MIN } from './auth'

export interface Statement {
  sql: string
  /** Text only, which is all `cf d1 query` takes; SQLite turns digits into integers again. */
  params: string[]
}

type Row = Record<string, unknown>

const text = (value: unknown) => {
  if (value instanceof Date) return String(value.getTime())
  if (typeof value === 'boolean') return String(Number(value))
  return String(value)
}

function insert(table: Table, row: Row, condition: string, ...params: string[]): Statement {
  const columns = Object.entries(getTableColumns(table)).filter(([key]) => row[key] != null)
  const names = columns.map(([, column]) => `"${column.name}"`).join(', ')
  const marks = columns.map(() => '?').join(', ')
  return {
    sql: `insert into "${getTableName(table)}" (${names}) select ${marks} where ${condition}`,
    params: [...columns.map(([key]) => text(row[key])), ...params],
  }
}

export async function ownerStatements(
  input: { email: string; name: string; password: string },
  secret: string,
) {
  const store: Record<string, Row[]> = {
    user: [],
    account: [],
    session: [],
    verification: [],
    twoFactor: [],
  }
  const auth = betterAuth({
    appName: 'badry.labs',
    baseURL: 'http://localhost',
    secret,
    database: memoryAdapter(store),
    emailAndPassword: { enabled: true, minPasswordLength: PASSWORD_MIN },
    plugins: [twoFactor({ skipVerificationOnEnable: true })],
  })
  const signUp = await auth.api.signUpEmail({ body: input, returnHeaders: true })
  const cookie = signUp.headers
    .getSetCookie()
    .map((line) => line.split(';')[0])
    .join('; ')
  const enabled = await auth.api.enableTwoFactor({
    body: { password: input.password },
    headers: new Headers({ cookie, origin: 'http://localhost' }),
  })
  if (enabled.method !== 'totp') throw new Error('The second step was not set up')

  const [user] = store.user ?? []
  const [account] = store.account ?? []
  const [second] = store.twoFactor ?? []
  if (!user || !account || !second) throw new Error('The owner was not created')
  const id = String(user.id)
  const isNew = 'exists (select 1 from "user" where "id" = ?)'
  const statements = [
    insert(schema.user, user, 'not exists (select 1 from "user")'),
    insert(schema.account, account, isNew, id),
    insert(schema.twoFactor, { id: crypto.randomUUID(), ...second }, isNew, id),
  ]
  return { userId: id, statements, totpUri: enabled.totpURI, recoveryCodes: enabled.backupCodes }
}
