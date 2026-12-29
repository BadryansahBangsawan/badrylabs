import {
  type Ok,
  type StoriesPage,
  StoriesQuery,
  type Story,
  StoryPatch,
} from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { count, desc, eq } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import { fail } from '../http'

const { stories } = schema

const columns = {
  id: stories.id,
  text: stories.text,
  name: stories.name,
  contact: stories.contact,
  state: stories.state,
  createdAt: stories.createdAt,
}

type Row = Omit<Story, 'createdAt'> & { createdAt: Date }
const toStory = (row: Row): Story => ({ ...row, createdAt: row.createdAt.toISOString() })

const gone = (c: Context) => fail(c, 404, 'not_found', 'Cerita ini sudah dihapus.')

export const storyRoutes = new Hono<{ Bindings: Env }>()

storyRoutes.get('/', async (c) => {
  const query = StoriesQuery.safeParse(c.req.query())
  if (!query.success) return fail(c, 400, 'invalid_request', 'Saringannya tidak dikenal.')
  const { state, page, pageSize } = query.data
  const db = createDb(c.env.DB)
  const where = state ? eq(stories.state, state) : undefined
  const [rows, [matching], [fresh]] = await db.batch([
    db
      .select(columns)
      .from(stories)
      .where(where)
      .orderBy(desc(stories.createdAt), desc(stories.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ n: count() }).from(stories).where(where),
    db.select({ n: count() }).from(stories).where(eq(stories.state, 'new')),
  ])
  return c.json({
    items: rows.map(toStory),
    page,
    pageSize,
    total: matching?.n ?? 0,
    newCount: fresh?.n ?? 0,
  } satisfies StoriesPage)
})

storyRoutes.get('/:id', async (c) => {
  const [row] = await createDb(c.env.DB)
    .select(columns)
    .from(stories)
    .where(eq(stories.id, c.req.param('id')))
  return row ? c.json(toStory(row)) : gone(c)
})

storyRoutes.patch('/:id', async (c) => {
  const patch = StoryPatch.safeParse(await c.req.json().catch(() => null))
  if (!patch.success) return fail(c, 400, 'invalid_request', 'Status itu tidak dikenal.', 'state')
  const [row] = await createDb(c.env.DB)
    .update(stories)
    .set(patch.data)
    .where(eq(stories.id, c.req.param('id')))
    .returning(columns)
  return row ? c.json(toStory(row)) : gone(c)
})

storyRoutes.delete('/:id', async (c) => {
  const id = c.req.param('id')
  // One batch is one transaction: the row and its audit line go together. Only the id is
  // logged, never what the visitor wrote.
  const [, deleted] = await c.env.DB.batch([
    c.env.DB.prepare(
      `insert into audit_log (id, at, actor, action, target, result)
       select ?, ?, 'owner', 'story.delete', id, 'ok' from stories where id = ?`,
    ).bind(crypto.randomUUID(), Date.now(), id),
    c.env.DB.prepare('delete from stories where id = ?').bind(id),
  ])
  return deleted?.meta.changes ? c.json({ ok: true } satisfies Ok) : gone(c)
})
