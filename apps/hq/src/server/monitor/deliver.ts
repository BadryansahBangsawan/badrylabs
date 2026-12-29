/**
 * Alert messages. The alert row is its own outbox: a message is due while its `sent` time is empty.
 * The queue carries only the id, and every cron run queues what is still due, so a failed send
 * needs no retry of its own. The consumer runs one at a time, which makes each message go once; only
 * a crash between sending and marking can repeat one.
 */
import { createDb, type Db, schema } from '@badrylabs/db'
import { and, eq, isNotNull, isNull, or } from 'drizzle-orm'
import { wibClock } from '../wib'
import { readSettings } from './settings'

export interface AlertMessage {
  alertId: string
}

export interface Channel {
  /** A channel without its key is left out; a message waits until one is set up. */
  configured: boolean
  send(text: string): Promise<void>
}

export function telegram(env: Env, post: typeof fetch = fetch): Channel {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chat } = env
  return {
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

/** Push to the Android app. Not set up until the Firebase service account exists. */
export const fcm = (): Channel => ({ configured: false, send: async () => {} })

export const channelsOf = (env: Env): Channel[] => [telegram(env), fcm()]

const due = or(
  isNull(schema.alerts.sentAt),
  and(isNotNull(schema.alerts.closedAt), isNull(schema.alerts.closedSentAt)),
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
} as const

export const closedTitle = (alert: Pick<Alert, 'kind' | 'title'>) =>
  alert.kind === 'server_down' ? 'Server hidup lagi' : `Selesai: ${alert.title}`

const minutes = (alert: Alert) =>
  Math.round(((alert.closedAt as Date).getTime() - alert.openedAt.getTime()) / 60_000)

const openedText = (alert: Alert) =>
  alert.kind === 'security'
    ? `🔐 ${alert.title}\n${alert.detail}\nPukul ${wibClock(alert.openedAt)} WIB`
    : `🔴 ${alert.title}\n${alert.detail}\nSejak ${wibClock(alert.openedAt)} WIB`

const closedText = (alert: Alert) =>
  `🟢 ${closedTitle(alert)}\n${alert.app ?? ''} · ${minutes(alert)} menit, sampai ${wibClock(alert.closedAt as Date)} WIB`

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
    await mark(db, id, { sentAt: now, ...(alert.closedAt && { closedSentAt: now }) })
    return
  }
  // Someone else in the account cannot wait for the morning.
  const quiet = alert.kind !== 'security' && notifications.quietHours
  if (quiet && within(wibClock(now), quiet)) return

  const ready = channels.filter((channel) => channel.configured)
  if (ready.length === 0) return
  const send = async (text: string) => {
    for (const channel of ready) await channel.send(text)
  }

  if (!alert.sentAt) {
    await send(openedText(alert))
    await mark(db, id, { sentAt: now })
  }
  if (alert.closedAt && !alert.closedSentAt) {
    await send(closedText(alert))
    await mark(db, id, { closedSentAt: now })
  }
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
