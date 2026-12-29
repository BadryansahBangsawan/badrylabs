import { env } from 'cloudflare:workers'
import { type SiteSnapshot, SNAPSHOT_KEY } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { beforeEach, describe, expect, it } from 'vitest'
import { withEdgeCache } from '../src/server/edge'
import { readSnapshot } from '../src/server/snapshot'

const snapshot: SiteSnapshot = samples.publishSite.normal
const publish = (value: SiteSnapshot) => env.SNAPSHOT.put(SNAPSHOT_KEY, JSON.stringify(value))
const cache = (caches as unknown as { default: Cache }).default

function site(commit: string) {
  let renders = 0
  const work: Promise<unknown>[] = []
  const app = withEdgeCache(
    async () => {
      renders++
      const published = await readSnapshot(env.SNAPSHOT)
      return new Response(`version ${published?.snapshot.version}`)
    },
    { kv: env.SNAPSHOT, cache, commit, keep: (p) => void work.push(p) },
  )
  return {
    renders: () => renders,
    async get(path = '/') {
      const response = await app(new Request(`https://badrylabs.com${path}`))
      await Promise.all(work)
      return response
    },
  }
}

beforeEach(() => publish(snapshot))

describe('the edge cache', () => {
  it('renders a page once, and again after a publication changes it', async () => {
    const web = site('a')
    await web.get()
    const again = await web.get('/?utm_source=x')
    expect(await again.text()).toBe(`version ${snapshot.version}`)
    expect(web.renders()).toBe(1)
    expect(again.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate')

    await publish({ ...snapshot, version: snapshot.version + 1 })
    expect(await (await web.get()).text()).toBe(`version ${snapshot.version + 1}`)
    expect(web.renders()).toBe(2)
  })

  it('leaves pages it does not know alone', async () => {
    const web = site('b')
    await web.get('/terkirim')
    await web.get('/terkirim')
    expect(web.renders()).toBe(2)
  })
})

describe('the snapshot web renders from', () => {
  it('stays the last good one when KV holds nonsense or fails', async () => {
    expect((await readSnapshot(env.SNAPSHOT))?.snapshot.version).toBe(snapshot.version)
    await env.SNAPSHOT.put(SNAPSHOT_KEY, '{"version":')
    expect((await readSnapshot(env.SNAPSHOT))?.snapshot).toEqual(snapshot)
    const broken = { get: () => Promise.reject(new Error('down')) } as unknown as KVNamespace
    expect((await readSnapshot(broken))?.snapshot).toEqual(snapshot)
  })
})
