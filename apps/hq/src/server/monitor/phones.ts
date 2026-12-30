/** The phones that get push messages: each hangs on a session, and leaves when that one ends. */
import { type Db, schema } from '@badrylabs/db'
import { eq, gt } from 'drizzle-orm'

const { devices, session } = schema

/** A session that ran out stays in its table, so it is left out here. */
export const livePhones = (db: Db, now: Date) =>
  db
    .select({ id: devices.id, fcmToken: devices.fcmToken })
    .from(devices)
    .innerJoin(session, eq(session.id, devices.sessionId))
    .where(gt(session.expiresAt, now))
