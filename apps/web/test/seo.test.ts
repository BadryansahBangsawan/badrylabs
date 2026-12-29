import { env } from 'cloudflare:workers'
import { SNAPSHOT_KEY } from '@badrylabs/contract'
import { samples } from '@badrylabs/contract/samples'
import { beforeAll, describe, expect, it } from 'vitest'
import { PAGES, type SitePage } from '../src/seo/pages'
import { headTags, sitemap, withSeo } from '../src/server/seo'

const origin = 'https://badrylabs.com'
const html =
  '<!doctype html><html><head><title>x</title><meta name="description" content="x"/></head><body></body></html>'
const app = withSeo(
  async () => new Response(html, { headers: { 'content-type': 'text/html' } }),
  env.SNAPSHOT,
)
const get = async (path: string) => app(new Request(`${origin}${path}`))
const both = PAGES.map((page): SitePage => ({ ...page, live: { id: true, en: true } }))

beforeAll(() => env.SNAPSHOT.put(SNAPSHOT_KEY, JSON.stringify(samples.publishSite.normal)))

describe('what search engines read', () => {
  it('gives a page its title, description, canonical and picture', async () => {
    const page = await (await get('/?utm=1')).text()
    expect(page).toContain('<title>badry.labs: Satu orang, lima aplikasi</title>')
    expect(page.match(/name="description"/g)).toHaveLength(1)
    expect(page).toContain('<link rel="canonical" href="https://badrylabs.com/">')
    expect(page).toContain('content="https://badrylabs.com/og/home-id.png"')
    const data = JSON.parse(page.match(/ld\+json">(.*?)<\/script>/)?.[1] ?? '{}')
    const types = data['@graph'].map((node: { '@type': string }) => node['@type'])
    expect(types[0]).toBe('Organization')
    expect(types.filter((t: string) => t === 'SoftwareApplication')).toHaveLength(5)
  })

  it('links the two languages of a page only when both exist', () => {
    const awet = both.find((p) => p.path === '/awet') as SitePage
    const tags = headTags(origin, awet, 'en', null)
    expect(tags).toContain('rel="canonical" href="https://badrylabs.com/en/awet"')
    expect(tags).toContain('hreflang="id" href="https://badrylabs.com/awet"')
    expect(tags).toContain('hreflang="en" href="https://badrylabs.com/en/awet"')
    expect(headTags(origin, { ...awet, live: { id: true, en: false } }, 'id', null)).not.toContain(
      'hreflang',
    )
  })

  it('lists every existing page in the sitemap, and names it in robots.txt', async () => {
    const all = sitemap(origin, both)
    expect(all.match(/<loc>/g)).toHaveLength(PAGES.length * 2)
    expect(all).toContain('<loc>https://badrylabs.com/en</loc>')
    const live = await (await get('/sitemap.xml')).text()
    expect(live).toContain('<loc>https://badrylabs.com/</loc>')
    expect(live).toContain(
      '<loc>https://badrylabs.com/privasi</loc><xhtml:link rel="alternate" hreflang="id" href="https://badrylabs.com/privasi"/><xhtml:link rel="alternate" hreflang="en" href="https://badrylabs.com/en/privacy"/>',
    )
    expect(live).toContain('<loc>https://badrylabs.com/en/privacy</loc>')
    expect(await (await get('/robots.txt')).text()).toContain(
      'Sitemap: https://badrylabs.com/sitemap.xml',
    )
  })
})
