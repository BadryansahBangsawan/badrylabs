import { DeviceRegistration, DeviceRemoval, type Ok } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { and, eq, ne } from 'drizzle-orm'
import { Hono } from 'hono'
import type { OwnerEnv } from '../auth/guard'
import { invalid } from './reply'

const { devices } = schema
const ok: Ok = { ok: true }

export const deviceRoutes = new Hono<OwnerEnv>()
  .post('/', async (c) => {
    const parsed = DeviceRegistration.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) return invalid(c, parsed.error)
    const { fcmToken, name = null, appVersion } = parsed.data
    const { sessionId } = c.get('owner')
    const db = createDb(c.env.DB)
    await db.batch([
      // One session is one install, so a new address replaces the one it had.
      db
        .delete(devices)
        .where(and(eq(devices.sessionId, sessionId), ne(devices.fcmToken, fcmToken))),
      db
        .insert(devices)
        .values({
          id: crypto.randomUUID(),
          fcmToken,
          name,
          appVersion,
          sessionId,
          createdAt: new Date(),
        })
        .onConflictDoUpdate({ target: devices.fcmToken, set: { name, appVersion, sessionId } }),
    ])
    return c.json(ok)
  })
  .delete('/', async (c) => {
    const parsed = DeviceRemoval.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) return invalid(c, parsed.error)
    await createDb(c.env.DB).delete(devices).where(eq(devices.fcmToken, parsed.data.fcmToken))
    return c.json(ok)
  })
