/**
 * Alert messages. The alert row is its own outbox: a message is due while a channel's `sent` time
 * is empty. Each channel has its own marks, so one that fails cannot repeat another's message.
 * The queue carries only the id, and every cron run queues what is still due, so a failed send
 * needs no retry of its own. The consumer runs one at a time, which makes each message go once; only
 * a crash between sending and marking can repeat one.
 */
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, eq, isNotNull, isNull, or } from 'drizzle-orm'
import { wibClock } from '../wib'
import { push } from './push'
import { readSettings } from './settings'

export interface AlertMessage {
  alertId: string
}

export type ChannelName = 'telegram' | 'push'

/** One of the two messages of an alert. */
export interface News {
  id: string
  key: string
  kind: string
  app: string | null
  title: string
  body: string
  closed: boolean
}

export interface Channel {
  name: ChannelName
  /** A channel without its key is left out; a message waits until one is set up. */
  configured: boolean
  /** `text` is the message as one piece, `news` the same in its parts. */
  send(text: string, news: News): Promise<void>
}

export function telegram(env: Env, post: typeof fetch = fetch): Channel {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = env
  return {
    name: 'telegram',
    configured: Boolean(token && chat),
    async send(text) {
      const response = await post(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text }),
        signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) throw new Error(`telegram http ${response.status}`)
    },
  }
}

export const channelsOf = (env: Env): Channel[] => [telegram(env), push(env)]

const MARKS = {
  telegram: { opened: 'sentAt', closed: 'closedSentAt' },
  push: { opened: 'pushSentAt', closed: 'pushClosedSentAt' },
} as const satisfies Record<ChannelName, unknown>

const { alerts } = schema
const due = or(
  isNull(alerts.sentAt),
  isNull(alerts.pushSentAt),
  and(isNotNull(alerts.closedAt), or(isNull(alerts.closedSentAt), isNull(alerts.pushClosedSentAt))),
)

export async function pendingAlerts(env: Env): Promise<string[]> {
  const rows = await createDb(env.DB)
    .select({ id: schema.alerts.id })
    .from(schema.alerts)
    .where(due)
  return rows.map((row) => row.id)
}

export async function queuePending(env: Env) {
  for (const alertId of await pendingAlerts(env)) await env.ALERTS.send({ alertId })
}

/** `from` to `to` in WIB, which may pass midnight. Equal ends mean never. */
const within = (clock: string, { from, to }: { from: string; to: string }) =>
  from <= to ? clock >= from && clock < to : clock >= from || clock < to

type Alert = typeof schema.alerts.$inferSelect

const switchOf = {
  server_down: 'serverDown',
  errors_up: 'errorsUp',
  quota: 'quota',
  low_review: 'lowReview',
  new_story: 'newStory',
} as const

/** An error report is told once and never ends, so its title stays what it says. */
export const closedTitle = (alert: Pick<Alert, 'key' | 'kind' | 'title'>) => {
  if (alert.key.startsWith('error:')) return alert.title
  return alert.kind === 'server_down' ? 'Server hidup lagi' : `Selesai: ${alert.title}`
}

const minutes = (alert: Alert) =>
  Math.round(((alert.closedAt as Date).getTime() - alert.openedAt.getTime()) / 60_000)

const openedText = (alert: Alert) =>
  alert.kind === 'new_story'
    ? `📩 ${alert.title}\n${alert.detail}`
    : alert.kind === 'security'
      ? `🔐 ${alert.title}\n${alert.detail}\nPukul ${wibClock(alert.openedAt)} WIB`
      : `🔴 ${alert.title}\n${alert.detail}\nSejak ${wibClock(alert.openedAt)} WIB`

const closedLine = (alert: Alert) =>
  `${alert.app ? `${alert.app} · ` : ''}${minutes(alert)} menit, sampai ${wibClock(alert.closedAt as Date)} WIB`

const closedText = (alert: Alert) => `🟢 ${closedTitle(alert)}\n${closedLine(alert)}`

const newsOf = ({ id, key, kind, app }: Alert, title: string, body: string, closed: boolean) => ({
  id,
  key,
  kind,
  app,
  title,
  body,
  closed,
})

const mark = (db: Db, id: string, value: Partial<Alert>) =>
  db.update(schema.alerts).set(value).where(eq(schema.alerts.id, id))

export async function deliverAlert(env: Env, id: string, now: Date, channels = channelsOf(env)) {
  const db = createDb(env.DB)
  const [alert] = await db.select().from(schema.alerts).where(eq(schema.alerts.id, id))
  if (!alert) return

  const { notifications } = await readSettings(db)
  const kind = switchOf[alert.kind as keyof typeof switchOf]
  if (kind && !notifications[kind]) {
    // Marked as sent, so switching it on later does not send old news.
    for (const name of Object.keys(MARKS) as ChannelName[]) await skip(db, alert, name, now)
    return
  }
  // Someone else in the account cannot wait for the morning.
  const quiet = alert.kind !== 'security' && notifications.quietHours
  if (quiet && within(wibClock(now), quiet)) return
  if (!channels.some((channel) => channel.configured)) return

  const failed: unknown[] = []
  for (const name of Object.keys(MARKS) as ChannelName[]) {
    const channel = channels.find((each) => each.name === name && each.configured)
    // Another channel carries the news; one that is set up later starts with what comes next.
    if (!channel) await skip(db, alert, name, now)
    else await sendOn(db, channel, alert, now).catch((error) => failed.push(error))
  }
  if (failed.length > 0) throw new AggregateError(failed, 'some channels failed')
}

async function sendOn(db: Db, channel: Channel, alert: Alert, now: Date) {
  const { opened, closed } = MARKS[channel.name]
  if (!alert[opened]) {
    await channel.send(openedText(alert), newsOf(alert, alert.title, alert.detail, false))
    const told = channel.name === 'telegram' && { alertedAt: now }
    await mark(db, alert.id, { [opened]: now, ...told })
  }
  if (alert.closedAt && !alert[closed]) {
    await channel.send(
      closedText(alert),
      newsOf(alert, closedTitle(alert), closedLine(alert), true),
    )
    await mark(db, alert.id, { [closed]: now })
  }
}

/** Marks what is due on a channel as done without sending it. */
async function skip(db: Db, alert: Alert, name: ChannelName, now: Date) {
  const { opened, closed } = MARKS[name]
  const value = {
    ...(!alert[opened] && { [opened]: now }),
    ...(alert.closedAt && !alert[closed] && { [closed]: now }),
  }
  if (Object.keys(value).length > 0) await mark(db, alert.id, value)
}

/** The queue consumer. A failed send is acknowledged: the row is still due and comes back. */
export async function consumeAlerts(
  batch: MessageBatch<AlertMessage>,
  env: Env,
  now = new Date(),
  channels = channelsOf(env),
) {
  for (const message of batch.messages) {
    try {
      await deliverAlert(env, message.body.alertId, now, channels)
    } catch {
      console.warn(JSON.stringify({ job: 'alerts', alert: message.body.alertId, error: 'send' }))
    }
    message.ack()
  }
}
