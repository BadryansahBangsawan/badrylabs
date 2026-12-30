import { type PublicVisit, SITE_PATHS } from '@badrylabs/contract'
import { visitorHash, withinLimit } from './visitor'
import { WHOLE_SITE } from './visits'
import { wibDay } from './wib'

const BOT =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp|curl|wget|python|java\/|go-http|node|bun\/|monitor|uptime/i

export const isBot = (agent: string) => !agent || BOT.test(agent)

const isSitePath = (path: string) =>
  (SITE_PATHS as readonly string[]).includes(path.replace(/^\/en(?=\/|$)/, '') || '/')

/** Counts a view or a click. Nothing that names the visitor is stored past tonight. */
export async function recordVisit(env: Env, visit: PublicVisit, ip: string, agent: string) {
  if (isBot(agent) || !isSitePath(visit.path)) return
  const caller = await visitorHash(env, ip, agent)
  if (!(await withinLimit(env, `visit:${caller}`, 120, 600_000))) return
  const day = wibDay()

  if (visit.type === 'click') {
    // `#` is in no path of `SITE_PATHS`, so only this can write such a row.
    const path = visit.target === 'repo' ? `${visit.path}#repo` : visit.path
    await env.DB.prepare(
      `insert into site_visits_daily (day, path, app, visitors, clicks) values (?, ?, ?, 0, 1)
       on conflict (day, path, app) do update set clicks = clicks + 1`,
    )
      .bind(day, path, visit.app)
      .run()
    return
  }

  // Counted only when not seen yet, and marked as seen in the same transaction.
  await env.DB.batch(
    [visit.path, WHOLE_SITE].flatMap((path) => [
      env.DB.prepare(
        `insert into site_visits_daily (day, path, app, visitors, clicks)
         select ?1, ?2, '', 1, 0
         where not exists (select 1 from visit_seen where day = ?1 and path = ?2 and hash = ?3)
         on conflict (day, path, app) do update set visitors = visitors + 1`,
      ).bind(day, path, caller),
      env.DB.prepare('insert or ignore into visit_seen (day, path, hash) values (?, ?, ?)').bind(
        day,
        path,
        caller,
      ),
    ]),
  )
}

/** Midnight in WIB: the hashes of the day that ended and the salt that made them are removed. */
export async function forgetVisitors(env: Env, now = Date.now()) {
  const today = wibDay(now)
  await env.DB.batch([
    env.DB.prepare('delete from visit_seen where day < ?').bind(today),
    env.DB.prepare(
      `delete from settings where key = 'visit_salt' and json_extract(value, '$.day') < ?`,
    ).bind(today),
    env.DB.prepare('delete from rate_limits where "window" < ? and key like \'story:%\'').bind(
      Math.floor(now / 3_600_000),
    ),
    env.DB.prepare('delete from rate_limits where "window" < ? and key like \'visit:%\'').bind(
      Math.floor(now / 600_000),
    ),
  ])
}
