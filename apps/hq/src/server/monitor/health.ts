import { OpsHealth } from '@badrylabs/contract'
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { getOps, TIMEOUT_MS } from './ops'
import { type Target, targets } from './targets'

const downKey = (target: Target) => `down:${target.slug}`

/** Two failures in a row open an alert, one success closes it. Events follow the alert. */
async function settle(db: Db, target: Target, now: Date) {
  const [last, before] = await db
    .select({ ok: schema.healthChecks.ok })
    .from(schema.healthChecks)
    .where(eq(schema.healthChecks.app, target.slug))
    .orderBy(desc(schema.healthChecks.checkedAt))
    .limit(2)
  const [open] = await db
    .select()
    .from(schema.alerts)
    .where(and(eq(schema.alerts.key, downKey(target)), isNull(schema.alerts.closedAt)))

  const event = (kind: 'down' | 'up', alertId: string, label: string) =>
    db.insert(schema.events).values({
      id: crypto.randomUUID(),
      kind,
      app: target.slug,
      at: now,
      detail: { label },
      dedupKey: `${kind}:${alertId}`,
    })

  if (open && last?.ok) {
    await db.batch([
      db.update(schema.alerts).set({ closedAt: now }).where(eq(schema.alerts.id, open.id)),
      event('up', open.id, 'Server hidup lagi'),
    ])
  } else if (!open && last && !last.ok && before && !before.ok) {
    const id = crypto.randomUUID()
    await db.batch([
      db.insert(schema.alerts).values({
        id,
        key: downKey(target),
        kind: 'server_down',
        app: target.slug,
        title: `${target.name} tidak menjawab`,
        detail: 'Dua pemeriksaan berturut-turut gagal.',
        openedAt: now,
      }),
      event('down', id, 'Server mati'),
    ])
  }
}

export async function checkHealth(env: Env, now: Date, timeout = TIMEOUT_MS) {
  const db = createDb(env.DB)
  await Promise.all(
    targets(env).map(async (target) => {
      const answer = await getOps(target, 'health', timeout)
      const health = OpsHealth.safeParse(answer.body)
      // `degraded` still answers: that is not a server that is down.
      const ok = answer.error === null && health.success
      await db.insert(schema.healthChecks).values({
        app: target.slug,
        checkedAt: now,
        ok,
        statusCode: answer.status,
        responseMs: answer.ms,
        version: health.success ? health.data.version : null,
        error: ok ? null : (answer.error ?? 'bad answer'),
      })
      await settle(db, target, now)
    }),
  )
}
