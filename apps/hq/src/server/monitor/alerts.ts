/** Opening and closing an alert by its key. Each does nothing when it is already so. */
import type { Alert } from '@badrylabs/contract'
import { type Db, schema } from '@badrylabs/db'
import { and, eq, isNull } from 'drizzle-orm'

export type NewAlert = Pick<Alert, 'key' | 'kind' | 'app' | 'title' | 'detail'>

export const raise = (db: Db, now: Date, alert: NewAlert) =>
  db
    .insert(schema.alerts)
    .values({ id: crypto.randomUUID(), openedAt: now, ...alert })
    // The partial unique index keeps one open alert per key.
    .onConflictDoNothing()

export const resolve = (db: Db, now: Date, key: string) =>
  db
    .update(schema.alerts)
    .set({ closedAt: now })
    .where(and(eq(schema.alerts.key, key), isNull(schema.alerts.closedAt)))
