import { type Site, SiteDraft } from '@badrylabs/contract'
import { type Context, Hono } from 'hono'
import { fail } from '../http'
import { hasChanges, publish, published, readContacts, readDraft, revert, saveDraft } from '../site'
import { visitSummary } from '../visits'

type AppContext = Context<{ Bindings: Env }>

async function siteState(env: Env): Promise<Site> {
  const [draft, { snapshot, previous }, visits] = await Promise.all([
    readDraft(env),
    published(env),
    visitSummary(env),
  ])
  return {
    draft,
    published: snapshot,
    previousVersion: previous?.version ?? null,
    hasChanges: await hasChanges(env, draft),
    visits,
  }
}

const state = async (c: AppContext) => c.json(await siteState(c.env))

export const siteRoutes = new Hono<{ Bindings: Env }>()

siteRoutes.get('/', state)

siteRoutes.put('/', async (c) => {
  const parsed = SiteDraft.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path ?? []
    const message = path.includes('link')
      ? 'Tautannya harus diawali https://'
      : 'Ada isian yang belum pas.'
    return fail(c, 400, 'invalid_request', message, path.join('.') || undefined)
  }
  const slugs = parsed.data.apps.map((app) => app.slug)
  if (new Set(slugs).size !== slugs.length) {
    return fail(c, 400, 'invalid_request', 'Satu app hanya boleh ada sekali.', 'apps')
  }
  await saveDraft(c.env, parsed.data)
  return state(c)
})

siteRoutes.post('/publish', async (c) => {
  const contacts = await readContacts(c.env)
  if (!contacts) return fail(c, 409, 'conflict', 'Isi kontak dulu di Pengaturan.')
  const draft = await readDraft(c.env)
  return c.json(await publish(c.env, { apps: draft.apps, contacts }))
})

siteRoutes.post('/revert', async (c) => {
  const snapshot = await revert(c.env)
  return snapshot ? c.json(snapshot) : fail(c, 409, 'conflict', 'Belum ada versi sebelumnya.')
})
