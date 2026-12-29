import { type HistoryItem, type HistoryPage, HistoryQuery } from '@badrylabs/contract'
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, count, desc, eq, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { invalid } from './reply'

type Filter = Partial<Pick<HistoryQuery, 'app' | 'actor'>>

/**
 * The newest `limit` rows of each log, and how many each holds. Events are the system's, so a
 * filter on the owner matches none of them.
 */
export function historyQueries(db: Db, { app, actor }: Filter, limit: number) {
  const { auditLog: audit, events } = schema
  const audited = and(
    app ? eq(audit.app, app) : undefined,
    actor ? eq(audit.actor, actor) : undefined,
  )
  const noticed = and(app ? eq(events.app, app) : undefined, actor === 'owner' ? sql`0` : undefined)
  return [
    db.select().from(audit).where(audited).orderBy(desc(audit.at)).limit(limit),
    db.select().from(events).where(noticed).orderBy(desc(events.at)).limit(limit),
    db.select({ total: count() }).from(audit).where(audited),
    db.select({ total: count() }).from(events).where(noticed),
  ] as const
}

export const historyRoutes = new Hono<{ Bindings: Env }>().get('/history', async (c) => {
  const query = HistoryQuery.safeParse(c.req.query())
  if (!query.success) return invalid(c, query.error)
  const { page, pageSize } = query.data
  const db = createDb(c.env.DB.withSession('first-unconstrained'))
  const [audit, events, [audited], [noticed]] = await db.batch(
    historyQueries(db, query.data, page * pageSize),
  )

  const items: HistoryItem[] = [
    ...audit.map((row) => ({
      id: row.id,
      source: 'audit' as const,
      at: row.at.toISOString(),
      actor: row.actor,
      action: row.action,
      app: row.app as HistoryItem['app'],
      target: row.target,
      result: row.result,
      label: null,
    })),
    ...events.map((row) => ({
      id: row.id,
      source: 'event' as const,
      at: row.at.toISOString(),
      actor: 'system' as const,
      action: row.kind,
      app: row.app as HistoryItem['app'],
      target: null,
      result: null,
      label: (row.detail as { label?: string } | null)?.label ?? null,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return c.json({
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: (audited?.total ?? 0) + (noticed?.total ?? 0),
  } satisfies HistoryPage)
})
