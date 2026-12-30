import type { Ok, SignedInDevices } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { and, desc, eq, gt } from 'drizzle-orm'
import { Hono } from 'hono'
import { fail } from '../fail'
import type { OwnerEnv } from './guard'

const { session } = schema
const ok: Ok = { ok: true }

/** Where the owner is signed in. Ending a session also drops its push token. */
export const sessionRoutes = new Hono<OwnerEnv>()

sessionRoutes.get('/', async (c) => {
  const { userId, sessionId } = c.get('owner')
  const rows = await createDb(c.env.DB)
    .select()
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.updatedAt))
  return c.json({
    items: rows.map((row) => ({
      id: row.id,
      current: row.id === sessionId,
      userAgent: row.userAgent || null,
      signedInAt: row.createdAt.toISOString(),
      lastSeenAt: row.updatedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    })),
  } satisfies SignedInDevices)
})

sessionRoutes.delete('/:id', async (c) => {
  const ended = await createDb(c.env.DB)
    .delete(session)
    .where(and(eq(session.id, c.req.param('id')), eq(session.userId, c.get('owner').userId)))
    .returning({ id: session.id })
  if (ended.length === 0) return fail(404, 'not_found', 'Perangkat ini sudah keluar.')
  return c.json(ok)
})

sessionRoutes.delete('/', async (c) => {
  await createDb(c.env.DB)
    .delete(session)
    .where(eq(session.userId, c.get('owner').userId))
  return c.json(ok)
})
