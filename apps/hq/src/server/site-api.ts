import { type ApiError, type ErrorCode, PublicStory } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { eq } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import { notFound } from './not-found'

type AppContext = Context<{ Bindings: Env }>

const fail = (c: AppContext, status: 400 | 409, code: ErrorCode, message: string, field?: string) =>
  c.json({ error: { code, message, field } } satisfies ApiError, status)

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** What the public site may ask of hq. Served only to web, see site-entrypoint.ts. */
export const siteApi = new Hono<{ Bindings: Env }>().basePath('/api/public')

siteApi.notFound(notFound)

siteApi.post('/stories', async (c) => {
  const key = c.req.header('idempotency-key')
  if (!key) return fail(c, 400, 'invalid_request', 'Kirim ulang dari formulirnya.')

  const parsed = PublicStory.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]?.toString()
    return fail(c, 400, 'invalid_request', 'Ada isian yang belum pas.', field)
  }

  const { text, name, contact, locale } = parsed.data
  const requestHash = await sha256(JSON.stringify([text, name, contact, locale]))
  const db = createDb(c.env.DB)
  // The unique index on the key makes two requests at once end as one row.
  await db
    .insert(schema.stories)
    .values({
      id: crypto.randomUUID(),
      text,
      name,
      contact,
      locale,
      idempotencyKey: key,
      requestHash,
      createdAt: new Date(),
    })
    .onConflictDoNothing({ target: schema.stories.idempotencyKey })
  const [stored] = await db
    .select({ id: schema.stories.id, requestHash: schema.stories.requestHash })
    .from(schema.stories)
    .where(eq(schema.stories.idempotencyKey, key))

  if (stored?.requestHash !== requestHash) {
    return fail(c, 409, 'conflict', 'Cerita ini sudah berubah, kirim sekali lagi.')
  }
  return c.json({ id: stored.id }, 201)
})
