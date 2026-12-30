/**
 * The daily read of Google Play: crash and ANR rate, installs, rating, the top crashes and the
 * reviews of each app in Play. A part that fails keeps what was read before and is tried again the
 * next hour; a number without data is not written, so it stays empty and never becomes zero.
 */
import { APPS } from '../apps'
import { readSetting, writeSetting } from '../site'
import { wibDay } from '../wib'
import {
  type Crash,
  monthlyReport,
  PlayError,
  type ReportKind,
  type Review,
  recentReviews,
  topCrashes,
  vitalRate,
} from './play-api'

/** A review is removed this long after it was last written. */
const KEEP_MS = 365 * 86_400_000
/** The owner cannot close an alert, so one about a review ends by itself. */
const ALERT_MS = 30 * 86_400_000
/** A rating this low is told, as the switch in Pengaturan says: 1 to 3. */
const LOW = 3

export const PLAY_APPS = APPS.flatMap((app) =>
  'play' in app ? [{ slug: app.slug, name: app.name, id: app.play }] : [],
)

export interface PlayStore {
  /** The WIB day that was last read whole. */
  day?: string
  crashes?: Partial<Record<(typeof PLAY_APPS)[number]['slug'], Crash[]>>
}

const metric = (env: Env, app: string, name: string, rows: { day: string; value: number }[]) => {
  const insert = env.DB.prepare(
    `insert into daily_metrics (app, day, metric, value) values (?, ?, ?, ?)
     on conflict (app, day, metric) do update set value = excluded.value`,
  )
  return rows.map(({ day, value }) => insert.bind(app, day, name, value))
}

/** Closed without a message: nothing happened that the owner has to hear of. */
const CLOSE = `update alerts set closed_at = ?1, closed_sent_at = ?1, push_closed_sent_at = ?1
  where kind = 'low_review' and closed_at is null`

/**
 * The review, its event and its alert in one batch, so the alert is queued exactly when the review
 * is kept. An alert is opened once for a review, also after it was closed.
 */
function keep(env: Env, app: (typeof PLAY_APPS)[number], review: Review, now: number) {
  const key = `review:${app.slug}:${review.reviewId}`
  return [
    env.DB.prepare(
      `insert into play_reviews (app, review_id, stars, text, version, at) values (?, ?, ?, ?, ?, ?)
       on conflict (app, review_id) do update
       set stars = excluded.stars, text = excluded.text, version = excluded.version, at = excluded.at
       where excluded.at >= play_reviews.at`,
    ).bind(app.slug, review.reviewId, review.stars, review.text, review.version, review.at),
    env.DB.prepare(
      `insert or ignore into events (id, kind, app, at, detail, dedup_key)
       values (?, 'review', ?, ?, ?, ?)`,
    ).bind(
      crypto.randomUUID(),
      app.slug,
      review.at,
      JSON.stringify({ label: `Ulasan bintang ${review.stars}` }),
      key,
    ),
    review.stars <= LOW
      ? env.DB.prepare(
          `insert into alerts (id, key, kind, app, title, detail, opened_at)
           select ?1, ?2, 'low_review', ?3, ?4, ?5, ?6
           where not exists (select 1 from alerts where key = ?2)`,
        ).bind(
          crypto.randomUUID(),
          key,
          app.slug,
          `Ulasan bintang ${review.stars} di ${app.name}`,
          'Baca isinya di hq.',
          now,
        )
      : env.DB.prepare(`${CLOSE} and key = ?2`).bind(now, key),
  ]
}

/** `undefined` when there is nothing to do, `false` when a part could not be read. */
export async function syncPlay(env: Env, now: Date): Promise<boolean | undefined> {
  const time = now.getTime()
  const today = wibDay(now)
  // Also without a key: what is kept is removed in time.
  await env.DB.batch([
    env.DB.prepare('delete from play_reviews where at < ?').bind(time - KEEP_MS),
    env.DB.prepare(`${CLOSE} and opened_at < ?2`).bind(time, time - ALERT_MS),
  ])
  if (!env.PLAY_SERVICE_ACCOUNT) return undefined
  const before = (await readSetting(env, 'play')) as PlayStore | undefined
  if (before?.day === today) return undefined
  const store: PlayStore = { ...before, crashes: { ...before?.crashes } }

  let ok = true
  const part = async (app: string, name: string, work: () => Promise<unknown>) => {
    try {
      await work()
    } catch (error) {
      ok = false
      // Any other message can quote what Google sent.
      const { message, name: kind } = error as Error
      const safe = error instanceof PlayError || /^(play|google) /.test(message)
      console.error(
        JSON.stringify({ message: 'play_failed', app, part: name, error: safe ? message : kind }),
      )
    }
  }
  const write = async (statements: D1PreparedStatement[]) => {
    if (statements.length > 0) await env.DB.batch(statements)
  }
  const month = today.slice(0, 7)
  const lastMonth = new Date(Date.parse(`${month}-01T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 7)

  for (const app of PLAY_APPS) {
    for (const kind of ['crash', 'anr'] as const) {
      await part(app.slug, kind, async () => {
        const read = await vitalRate(env, app.id, kind)
        if (read) await write(metric(env, app.slug, `${kind}_rate`, [read]))
      })
    }
    await part(app.slug, 'issues', async () => {
      const read = await topCrashes(env, app.id, now)
      if (read) store.crashes = { ...store.crashes, [app.slug]: read }
    })
    await part(app.slug, 'reviews', async () => {
      const read = (await recentReviews(env, app.id)) ?? []
      await write(
        read
          .filter((review) => review.at >= time - KEEP_MS)
          .flatMap((review) => keep(env, app, review, time)),
      )
    })
    if (!env.PLAY_REPORTS_BUCKET) continue
    for (const kind of ['installs', 'rating'] satisfies ReportKind[]) {
      const months = [lastMonth, month]
      let missing = 0
      // The new month has no file in its first days.
      for (const of of months) {
        await part(app.slug, `${kind} ${of}`, async () => {
          const rows = await monthlyReport(env, app.id, kind, of)
          if (rows) await write(metric(env, app.slug, kind, rows))
          else missing++
        })
      }
      // Right for an app without installs yet, wrong for a released one: then the name of the file
      // or of the bucket is not what Google uses.
      if (missing === months.length) {
        console.warn(JSON.stringify({ message: 'play_report_missing', app: app.slug, kind }))
      }
    }
  }
  if (ok) store.day = today
  await writeSetting(env, 'play', store)
  return ok
}
