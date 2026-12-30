import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import {
  ApiError,
  firstSite,
  Site,
  type SiteApp,
  SiteSnapshot,
  SNAPSHOT_KEY,
} from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { writeSetting } from '../src/server/site'
import { ownerApi } from './owner'

const db = () => createDb(env.DB)
const call = (path: string, method = 'GET', body?: unknown) =>
  owner(`/api/v1/site${path}`, {
    method,
    ...(body !== undefined && {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })

const app = (title: string): SiteApp => ({
  slug: 'catatkerja',
  order: 0,
  status: 'shown',
  title: { id: title, en: title },
  button: { id: 'Buka', en: 'Open' },
  link: 'https://example.com/app',
})
const contacts = { instagram: 'badry.labs', whatsapp: '6281200000000' }
const live = async () => SiteSnapshot.parse(await env.SNAPSHOT.get(SNAPSHOT_KEY, 'json'))

let owner: Awaited<ReturnType<typeof ownerApi>>
beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
  owner = await ownerApi()
})
beforeEach(async () => {
  await db().delete(schema.siteVersions)
  await db().delete(schema.apps)
  await db().delete(schema.settings)
  await env.SNAPSHOT.delete(SNAPSHOT_KEY)
  await writeSetting(env, 'contacts', contacts)
})

describe('site', () => {
  it('starts with the first content, saves a draft and reports it as not yet published', async () => {
    expect(Site.parse(await (await call('')).json())).toMatchObject({
      draft: { apps: firstSite.apps },
      published: null,
      previousVersion: null,
      hasChanges: true,
    })
    const saved = Site.parse(await (await call('', 'PUT', { apps: [app('Satu')] })).json())
    expect(saved).toMatchObject({ draft: { apps: [app('Satu')] }, hasChanges: true })
    expect(await env.SNAPSHOT.get(SNAPSHOT_KEY)).toBeNull()
  })

  it('refuses a link that is not https, and an app named twice', async () => {
    const bad = await call('', 'PUT', { apps: [{ ...app('x'), link: 'http://example.com' }] })
    expect(ApiError.parse(await bad.json()).error.field).toBe('apps.0.link')
    expect((await call('', 'PUT', { apps: [app('a'), app('b')] })).status).toBe(400)
  })

  it('publishes a new version to KV, and reverts to the previous one as a newer one', async () => {
    await call('', 'PUT', { apps: [app('Satu')] })
    const first = SiteSnapshot.parse(await (await call('/publish', 'POST')).json())
    expect(await live()).toEqual(first)

    await call('', 'PUT', { apps: [app('Dua')] })
    const second = SiteSnapshot.parse(await (await call('/publish', 'POST')).json())
    expect(second.version).toBeGreaterThan(first.version)
    expect((await live()).apps).toEqual([app('Dua')])

    const back = SiteSnapshot.parse(await (await call('/revert', 'POST')).json())
    expect(back.version).toBeGreaterThan(second.version)
    expect(back.apps).toEqual([app('Satu')])
    expect(await live()).toEqual(back)
    expect(Site.parse(await (await call('')).json())).toMatchObject({
      previousVersion: second.version,
      hasChanges: true,
    })
  })

  it('makes one version when Terbitkan is tapped twice at once', async () => {
    await call('', 'PUT', { apps: [app('Satu')] })
    await Promise.all([call('/publish', 'POST'), call('/publish', 'POST')])
    await call('/publish', 'POST')
    expect(await db().select().from(schema.siteVersions)).toHaveLength(1)
  })

  it('refuses to revert without a previous version', async () => {
    expect((await call('/revert', 'POST')).status).toBe(409)
  })

  it('publishes the known contacts before the settings were ever saved', async () => {
    await db().delete(schema.settings)
    const first = SiteSnapshot.parse(await (await call('/publish', 'POST')).json())
    expect(first.contacts.instagram).toBe('badry.labs')
  })
})
