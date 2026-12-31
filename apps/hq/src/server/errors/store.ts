/**
 * The errors of both apps: one row per error and version that counts, and one message through the
 * alert outbox when the row is new. A repeat costs a count and no message.
 */
import type { ErrorReport } from '@badrylabs/contract'
import { cleanText, redact } from '@badrylabs/ui/report'
import { sha256 } from '../http'
import { queuePending } from '../monitor/deliver'

/** New rows, and so messages, per hour and side, whoever sends them. */
const NEW_PER_HOUR = 10
const KEEP_MS = 30 * 86_400_000

export interface ErrorFrom extends ErrorReport {
  app: 'web' | 'hq'
  /** `app`: the Android app. */
  side: 'browser' | 'server' | 'app'
}

/** Without query and fragment. A script's name stays whole: it says where to look. */
const bare = (path: string) => (path.split(/[?#]/)[0] as string).slice(0, 200)

/**
 * Names of code as a chat shows them. A chat turns `a.stranger.com` into a link, and anybody can
 * send a report, so no dot is left.
 */
const withoutPackages = (kinds: string, place: string) => ({
  message: kinds
    .split(' < ')
    .map((kind) => kind.split('.').at(-1))
    .join(' < '),
  script: place.split('.').slice(-2).join('#'),
})

export async function recordError(env: Env, report: ErrorFrom, now = Date.now()) {
  const { app, side, line, version } = report
  // The app sends names of code and nothing else, long ones too; its schema sees to that.
  const message = side === 'app' ? report.message : cleanText(report.message)
  const script = bare(report.script)
  const path = redact(bare(report.path))
  const place = side === 'app' ? withoutPackages(message, script) : { message, script }
  const key = await sha256([app, side, version, message, script, line].join('\n'))
  const title =
    side === 'app'
      ? 'Aplikasi Android berhenti mendadak'
      : `Error baru di ${app === 'web' ? 'situs' : 'hq'} (${side})`

  // One batch is one transaction: the row and its message exist together or not at all.
  const [, notice] = await env.DB.batch([
    env.DB.prepare(
      `insert into app_errors
         (key, app, side, message, script, line, path, version, count, first_at, last_at)
       select ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?9
       where exists (select 1 from app_errors where key = ?1)
          or (select count(*) from app_errors where first_at > ?10 and side = ?3) < ?11
       on conflict (key) do update set count = count + 1, last_at = ?9`,
    ).bind(
      key,
      app,
      side,
      message,
      script,
      line,
      path,
      version,
      now,
      now - 3_600_000,
      NEW_PER_HOUR,
    ),
    // Born closed, like the message of a new story: it says something once.
    env.DB.prepare(
      `insert into alerts
         (id, key, kind, title, detail, opened_at, closed_at, closed_sent_at, push_closed_sent_at)
       select ?1, 'error:' || key, 'errors_up', ?2, ?3, ?4, ?4, ?4, ?4
       from app_errors where key = ?5 and count = 1`,
    ).bind(
      crypto.randomUUID(),
      title,
      `${place.message}\n${place.script}:${line} di ${path}\nversi ${version}`,
      now,
      key,
    ),
  ])
  if (!notice?.meta.changes) return
  // Only speeds it up: the next cron run queues whatever is still due.
  await queuePending(env).catch(() =>
    console.warn(JSON.stringify({ job: 'alerts', error: 'queue' })),
  )
}

/**
 * Thirty days after it was last seen, so one that still happens stays one row. The limits of an
 * hour that is over go too, those of the Android app's downloads as well.
 */
export async function forgetErrors(env: Env, now = Date.now()) {
  await env.DB.batch([
    env.DB.prepare('delete from app_errors where last_at < ?').bind(now - KEEP_MS),
    env.DB.prepare(
      `delete from rate_limits where "window" < ? and (key like 'error:%' or key like 'apk:%')`,
    ).bind(Math.floor(now / 3_600_000)),
  ])
}
