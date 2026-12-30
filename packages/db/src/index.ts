import { drizzle } from 'drizzle-orm/d1'
import * as schema from './schema'

export { DATABASE } from './database'
export { schema }

/** Pass `env.DB.withSession(...)` to read from a replica. */
export function createDb(d1: D1Database | D1DatabaseSession) {
  return drizzle(d1 as D1Database, { schema })
}
export type Db = ReturnType<typeof createDb>
export { type Backup, restoreStatements } from './restore'
