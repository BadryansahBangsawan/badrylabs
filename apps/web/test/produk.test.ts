import { env } from 'cloudflare:workers'
import { firstSite, type SiteSnapshot, SNAPSHOT_KEY } from '@badrylabs/contract'
import { isNotFound } from '@tanstack/react-router'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { HalamanAwet } from '../src/pages/awet'
import { bukaProduk } from '../src/pages/data'
import { berikutnya } from '../src/pages/kerangka'
import { PAGES } from '../src/seo/pages'
import { sitemap } from '../src/server/seo'

const hide = (...slugs: string[]): SiteSnapshot => ({
  ...firstSite,
  apps: firstSite.apps.map((app) =>
    slugs.includes(app.slug) ? { ...app, status: 'hidden' } : app,
  ),
})
const publish = (snapshot: SiteSnapshot) => env.SNAPSHOT.put(SNAPSHOT_KEY, JSON.stringify(snapshot))

beforeEach(() => publish(hide('catatkerja')))

describe('a hidden product', () => {
  it('has no page', async () => {
    const answer = await bukaProduk('catatkerja').catch((error) => error)
    expect(isNotFound(answer)).toBe(true)
    expect((await bukaProduk('awet')).app.slug).toBe('awet')
  })

  it('is linked from nowhere: not the bar, not the way on, not the sitemap', async () => {
    const html = renderToStaticMarkup(
      createElement(HalamanAwet, { ...(await bukaProduk('awet')), lang: 'en' }),
    )
    expect(html).not.toContain('/catatkerja')
    expect(html).toMatch(/<a class="lanjut" href="\/en\/catatsaldo"/)
    const xml = sitemap('https://badrylabs.com', PAGES, hide('catatkerja').apps)
    expect(xml).not.toContain('/catatkerja')
    expect(xml).toContain('/en/awet<')
  })
})

it('leads to the next product in the published order, and from the last to the first', () => {
  const { apps } = firstSite
  expect(berikutnya(apps, 'catatkerja')).toBe('catatsaldo')
  expect(berikutnya(apps, 'awet')).toBe('catatkerja')
  expect(berikutnya(apps.slice(0, 1), 'catatkerja')).toBeUndefined()
})
