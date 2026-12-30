import { PublicStory, PublicVisit } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { siteErrorRoutes } from './errors/routes'
import { fail, sha256 } from './http'
import { queuePending } from './monitor/deliver'
import { storyNotice } from './monitor/story-notice'
import { notFound } from './not-found'
import { recordVisit } from './record-visit'
import { passesTurnstile } from './turnstile'
import { visitorHash, withinLimit } from './visitor'

const STORIES_PER_HOUR = 5

/** What the public site may ask of hq. Served only to web, see site-entrypoint.ts. */
export const siteApi = new Hono<{ Bindings: Env }>().basePath('/api/public')

siteApi.notFound(notFound)
siteApi.use(
  bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => fail(c, 400, 'invalid_request', 'Ceritanya kepanjangan.', 'text'),
  }),
)

siteApi.route('/errors', siteErrorRoutes)

async function storedStory(env: Env, key: string) {
  const [stored] = await createDb(env.DB)
    .select({ id: schema.stories.id, requestHash: schema.stories.requestHash })
    .from(schema.stories)
    .where(eq(schema.stories.idempotencyKey, key))
  return stored
}

siteApi.post('/stories', async (c) => {
  const key = c.req.header('idempotency-key')
  if (!key || key.length < 8 || key.length > 100) {
    return fail(c, 400, 'invalid_request', 'Kirim ulang dari formulirnya.')
  }

  const parsed = PublicStory.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]?.toString()
    return fail(c, 400, 'invalid_request', 'Ada isian yang belum pas.', field)
  }

  const { text, name, contact, locale, turnstileToken, website } = parsed.data
  const botCheckFailed = () =>
    fail(c, 403, 'bot_check_failed', 'Cek anti-bot gagal. Muat ulang halaman, lalu kirim lagi.')
  if (website) return botCheckFailed()

  const requestHash = await sha256(JSON.stringify([text, name, contact, locale]))
  const answer = (stored: { id: string; requestHash: string }) =>
    stored.requestHash === requestHash
      ? c.json({ id: stored.id }, 201)
      : fail(c, 409, 'conflict', 'Cerita ini sudah berubah, kirim sekali lagi.')

  // A story already taken answers again without spending quota or a used bot-check token.
  const known = await storedStory(c.env, key)
  if (known) return answer(known)

  const ip = c.req.header('x-client-ip') ?? ''
  const caller = await visitorHash(c.env, ip)
  if (!(await withinLimit(c.env, `story:${caller}`, STORIES_PER_HOUR, 3_600_000))) {
    c.header('retry-after', '3600')
    return fail(c, 429, 'rate_limited', 'Terlalu sering. Coba lagi sejam lagi.')
  }

  try {
    if (!(await passesTurnstile(c.env, turnstileToken, ip, key))) {
      // The twin of this request may have spent the token and stored the story meanwhile.
      const twin = await storedStory(c.env, key)
      return twin ? answer(twin) : botCheckFailed()
    }
  } catch (error) {
    console.error(JSON.stringify({ message: 'turnstile_failed', error: (error as Error).message }))
    return fail(c, 503, 'app_unavailable', 'Cerita belum bisa dikirim. Coba lagi sebentar.')
  }

  // The unique index on the key makes two requests at once end as one row. The story and its
  // message are one batch, so neither exists without the other.
  const id = crypto.randomUUID()
  const insert = createDb(c.env.DB)
    .insert(schema.stories)
    .values({
      id,
      text,
      name,
      contact,
      locale,
      idempotencyKey: key,
      requestHash,
      createdAt: new Date(),
    })
    .onConflictDoNothing({ target: schema.stories.idempotencyKey })
    .toSQL()
  await c.env.DB.batch([
    c.env.DB.prepare(insert.sql).bind(...insert.params),
    storyNotice(c.env, id, Date.now()),
  ])
  // Only speeds it up: the next cron run queues whatever is still due.
  await queuePending(c.env).catch(() =>
    console.warn(JSON.stringify({ job: 'alerts', story: id, error: 'queue' })),
  )
  const stored = await storedStory(c.env, key)
  return stored ? answer(stored) : fail(c, 500, 'internal', 'Ada yang rusak di server.')
})

siteApi.post('/visits', async (c) => {
  const visit = PublicVisit.safeParse(await c.req.json().catch(() => null))
  if (!visit.success) return fail(c, 400, 'invalid_request', 'Isiannya tidak dikenal.')
  const ip = c.req.header('x-client-ip') ?? ''
  await recordVisit(c.env, visit.data, ip, c.req.header('x-client-agent') ?? '')
  return c.body(null, 204)
})
