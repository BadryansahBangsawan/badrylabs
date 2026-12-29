import type { Alert, Alerts } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { and, desc, isNotNull, isNull, notInArray } from 'drizzle-orm'
import { Hono } from 'hono'
import { closedTitle } from '../monitor/deliver'
import { STORY_KIND } from '../monitor/story-notice'

const CLOSED_SHOWN = 50

function view(row: typeof schema.alerts.$inferSelect): Alert {
  const closed = row.closedAt
  const downFor = closed && row.kind === 'server_down'
  return {
    id: row.id,
    key: row.key,
    kind: row.kind as Alert['kind'],
    level: closed ? 'info' : 'danger',
    app: row.app as Alert['app'],
    title: closed ? closedTitle(row) : row.title,
    detail: downFor
      ? `Mati ${Math.round((closed.getTime() - row.openedAt.getTime()) / 60_000)} menit`
      : row.detail,
    openedAt: row.openedAt.toISOString(),
    closedAt: closed?.toISOString() ?? null,
  }
}

export const alertRoutes = new Hono<{ Bindings: Env }>().get('/alerts', async (c) => {
  const db = createDb(c.env.DB.withSession('first-unconstrained'))
  const { alerts } = schema
  const [open, closed] = await db.batch([
    db.select().from(alerts).where(isNull(alerts.closedAt)).orderBy(desc(alerts.openedAt)),
    db
      .select()
      .from(alerts)
      // Messages only: a story is in its inbox, a change of the account in the history.
      .where(and(isNotNull(alerts.closedAt), notInArray(alerts.kind, [STORY_KIND, 'security'])))
      .orderBy(desc(alerts.closedAt))
      .limit(CLOSED_SHOWN),
  ])
  return c.json({ open: open.map(view), closed: closed.map(view) } satisfies Alerts)
})
