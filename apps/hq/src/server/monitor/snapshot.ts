import { OpsTotals } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { sql } from 'drizzle-orm'
import { wibDay } from '../wib'
import { getOps } from './ops'
import { targets } from './targets'

const metricsOf = ({ accounts, organizations }: OpsTotals) => ({
  accounts_total: accounts.total,
  new_today: accounts.newToday,
  new_7d: accounts.new7d,
  active_today: accounts.activeToday,
  active_7d: accounts.active7d,
  never_signed_in: accounts.neverSignedIn,
  disabled: accounts.disabled,
  ...(organizations && {
    organizations_total: organizations.total,
    organizations_active_7d: organizations.active7d,
    organizations_quiet_14d: organizations.quiet14d,
    organizations_frozen: organizations.frozen,
  }),
})

/**
 * Keeps today's totals per app; the last run of a WIB day is the one that stays. `false` when an
 * app gave none, `undefined` without an app to ask.
 */
export async function snapshotTotals(env: Env, now: Date) {
  const db = createDb(env.DB)
  const day = wibDay(now)
  const read = await Promise.all(
    targets(env).map(async (target) => {
      let answer = await getOps(target, 'totals')
      if (answer.error) answer = await getOps(target, 'totals')
      const totals = OpsTotals.safeParse(answer.body)
      if (answer.error || !totals.success) {
        console.warn(JSON.stringify({ job: 'snapshot', app: target.slug, error: answer.error }))
        return false
      }
      const rows = Object.entries(metricsOf(totals.data)).map(([metric, value]) => ({
        app: target.slug,
        day,
        metric,
        value,
      }))
      await db
        .insert(schema.dailyMetrics)
        .values(rows)
        .onConflictDoUpdate({
          target: [schema.dailyMetrics.app, schema.dailyMetrics.day, schema.dailyMetrics.metric],
          set: { value: sql`excluded.value` },
        })
      return true
    }),
  )
  return read.length > 0 ? read.every(Boolean) : undefined
}
