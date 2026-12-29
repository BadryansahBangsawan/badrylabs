/**
 * Push to the Android app: the data of `PushData` in the contract, to every phone that is signed
 * in. The alert row remembers which phones have each of its two messages, so a send that failed
 * for one is not repeated to the others.
 */
import type { PushData } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { eq } from 'drizzle-orm'
import type { Channel, News } from './deliver'
import { fcmSender } from './fcm'
import { livePhones } from './phones'

const { alerts, devices } = schema

/** What may wake a sleeping phone. The end of something never does. */
const URGENT = new Set<string>(['server_down', 'errors_up', 'security'])

/** By characters, so none is cut in half. Both together stay under FCM's 4096 bytes. */
const cut = (text: string, most: number) => [...text].slice(0, most).join('')

function pushData({ id, key, kind, app, title, body, closed }: News) {
  const story = kind === 'new_story'
  return {
    kind: kind as PushData['kind'],
    title: cut(title, 150),
    // The row holds the web's link; the app opens the story by its id.
    body: story ? 'Ketuk untuk membacanya.' : cut(body, 700),
    ...(app && { app: app as NonNullable<PushData['app']> }),
    ...(story ? { storyId: key.slice('story:'.length) } : { alertId: id }),
    ...(closed && { closed: 'true' as const }),
  } satisfies PushData
}

export function push(env: Env, send = fcmSender(env.FCM_SERVICE_ACCOUNT ?? '')): Channel {
  return {
    name: 'push',
    configured: Boolean(env.FCM_SERVICE_ACCOUNT),
    async send(_text, news) {
      const db = createDb(env.DB)
      const [row] = await db
        .select({ reached: alerts.pushReached })
        .from(alerts)
        .where(eq(alerts.id, news.id))
      const reached = new Set(row?.reached as string[] | null)
      const mark = (phone: string) => `${news.closed ? 'closed' : 'opened'}:${phone}`
      const waiting = (await livePhones(db, new Date())).filter(
        (phone) => !reached.has(mark(phone.id)),
      )
      const data = pushData(news)
      const urgent = !news.closed && URGENT.has(news.kind)
      const results = await Promise.allSettled(
        waiting.map(async (phone) => {
          if ((await send(phone.fcmToken, data, urgent)) === 'dead') {
            await db.delete(devices).where(eq(devices.id, phone.id))
          } else reached.add(mark(phone.id))
        }),
      )
      if (waiting.length > 0) {
        await db
          .update(alerts)
          .set({ pushReached: [...reached] })
          .where(eq(alerts.id, news.id))
      }
      const failed = results.flatMap((result) =>
        result.status === 'rejected' ? [result.reason as Error] : [],
      )
      if (failed.length === 0) return
      // The reasons hold a status only; see `fcm.ts`.
      console.warn(
        JSON.stringify({ job: 'push', failed: failed.length, error: failed[0]?.message }),
      )
      throw new AggregateError(failed, 'some phones failed')
    },
  }
}
