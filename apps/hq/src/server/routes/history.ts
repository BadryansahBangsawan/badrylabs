import { type HistoryItem, type HistoryPage, HistoryQuery, OpsAction } from '@badrylabs/contract'
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, count, desc, eq, gt, gte, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { eventLabel, openAlerts } from '../apps'
import { wibDay } from '../wib'
import { invalid } from './reply'

type Filter = Partial<Pick<HistoryQuery, 'app' | 'actor' | 'action'>>

const opsActions: ReadonlySet<string> = new Set(OpsAction.options.map((o) => o.shape.action.value))

/** An audit row in words the screens can use: the id of a person or business is no word. */
function auditItem(row: typeof schema.auditLog.$inferSelect): HistoryItem {
  const { title, recipients } = (row.detail ?? {}) as { title?: string; recipients?: number | null }
  return {
    id: row.id,
    source: 'audit',
    at: row.at.toISOString(),
    actor: row.actor,
    action: row.action,
    app: row.app as HistoryItem['app'],
    target: opsActions.has(row.action) ? null : row.target,
    result: row.result,
    label: null,
    ...(row.action === 'announcement.send' &&
      title && { announcement: { title, recipients: recipients ?? null } }),
  }
}

/**
 * The newest `limit` rows of each log, and how many each holds, in all and since `month` began. Events are the system's, so a
 * filter on the owner matches none of them.
 */
export function historyQueries(db: Db, { app, actor, action }: Filter, limit: number, month: Date) {
  const { auditLog: audit, events } = schema
  const audited = and(
    app ? eq(audit.app, app) : undefined,
    actor ? eq(audit.actor, actor) : undefined,
    action ? eq(audit.action, action) : undefined,
    // A request whose name and code are still being checked has no moment yet: it did nothing.
    gt(audit.at, new Date(0)),
  )
  const noticed = and(
    app ? eq(events.app, app) : undefined,
    actor === 'owner' || action ? sql`0` : undefined,
  )
  return [
    db.select().from(audit).where(audited).orderBy(desc(audit.at)).limit(limit),
    db.select().from(events).where(noticed).orderBy(desc(events.at)).limit(limit),
    db.select({ total: count() }).from(audit).where(audited),
    db.select({ total: count() }).from(events).where(noticed),
    db
      .select({ total: count() })
      .from(audit)
      .where(and(audited, gte(audit.at, month))),
    db
      .select({ total: count() })
      .from(events)
      .where(and(noticed, gte(events.at, month))),
    openAlerts(db),
  ] as const
}

export const historyRoutes = new Hono<{ Bindings: Env }>().get('/history', async (c) => {
  const query = HistoryQuery.safeParse(c.req.query())
  if (!query.success) return invalid(c, query.error)
  const { page, pageSize } = query.data
  const db = createDb(c.env.DB.withSession('first-unconstrained'))
  const month = new Date(`${wibDay().slice(0, 7)}-01T00:00:00+07:00`)
  const [audit, events, [audited], [noticed], [auditedNow], [noticedNow], open] = await db.batch(
    historyQueries(db, query.data, page * pageSize, month),
  )

  const items: HistoryItem[] = [
    ...audit.map(auditItem),
    ...events.map((row) => ({
      id: row.id,
      source: 'event' as const,
      at: row.at.toISOString(),
      actor: 'system' as const,
      action: row.kind,
      app: row.app as HistoryItem['app'],
      target: null,
      result: null,
      label: eventLabel(row.detail),
    })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  return c.json({
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: (audited?.total ?? 0) + (noticed?.total ?? 0),
    thisMonth: (auditedNow?.total ?? 0) + (noticedNow?.total ?? 0),
    openAlerts: open.length,
  } satisfies HistoryPage)
})
