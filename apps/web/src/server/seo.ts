/**
 * What search engines and link previews read. It is added to the finished HTML, so pages carry it
 * without any markup of their own.
 */
import { firstSite, type Locale, type SiteSnapshot } from '@badrylabs/contract'
import { findPage, localePath, PAGES, type SitePage } from '../seo/pages'
import { readSnapshot } from './snapshot'

type Fetch = (request: Request) => Response | Promise<Response>

const LOCALES: Locale[] = ['id', 'en']

const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

export const ogImage = (page: SitePage, locale: Locale) =>
  `/og/${page.path.slice(1) || 'home'}-${locale}.png`

/** Every page that exists, with its other language. */
export function sitemap(origin: string, pages = PAGES, apps: SiteSnapshot['apps'] = []): string {
  // The page of a hidden product is a 404.
  const hidden = new Set(apps.filter(({ status }) => status === 'hidden').map(({ slug }) => slug))
  const shown = pages.filter(({ app }) => !app || !hidden.has(app))
  const urls = shown.flatMap((page) => {
    const live = LOCALES.filter((locale) => page.live[locale])
    const alternates = live.map(
      (locale) =>
        `<xhtml:link rel="alternate" hreflang="${locale}" href="${origin}${localePath(page.path, locale)}"/>`,
    )
    return live.map(
      (locale) =>
        `<url><loc>${origin}${localePath(page.path, locale)}</loc>${alternates.join('')}</url>`,
    )
  })
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`
}

export const robots = (origin: string) =>
  `User-agent: *\nDisallow: /api/\nDisallow: /unduh/\n\nSitemap: ${origin}/sitemap.xml\n`

function structuredData(
  origin: string,
  page: SitePage,
  locale: Locale,
  snapshot: SiteSnapshot | null,
) {
  const organization = {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: 'badry.labs',
    url: `${origin}/`,
    ...(snapshot && { sameAs: [`https://instagram.com/${snapshot.contacts.instagram}`] }),
  }
  // Only published apps, with what is true of them: no ratings, no user numbers.
  const apps = (snapshot?.apps ?? [])
    .filter((app) => app.status !== 'hidden' && (page.path === '/' || app.slug === page.app))
    .map((app) => ({
      '@type': 'SoftwareApplication',
      name: PAGES.find((p) => p.app === app.slug)?.text[locale].title.split(':')[0],
      url: app.link ?? `${origin}${localePath(`/${app.slug}`, locale)}`,
      publisher: { '@id': organization['@id'] },
    }))
  return { '@context': 'https://schema.org', '@graph': [organization, ...apps] }
}

export function headTags(
  origin: string,
  page: SitePage,
  locale: Locale,
  snapshot: SiteSnapshot | null,
): string {
  const { title, description } = page.text[locale]
  const url = `${origin}${localePath(page.path, locale)}`
  const image = `${origin}${ogImage(page, locale)}`
  const meta = (key: 'name' | 'property', name: string, content: string) =>
    `<meta ${key}="${name}" content="${escapeHtml(content)}">`
  const alternate = (lang: string, to: Locale) =>
    `<link rel="alternate" hreflang="${lang}" href="${origin}${localePath(page.path, to)}">`
  const data = JSON.stringify(structuredData(origin, page, locale, snapshot))
  return [
    meta('name', 'description', description),
    `<link rel="canonical" href="${url}">`,
    ...(page.live.id && page.live.en
      ? [alternate('id', 'id'), alternate('en', 'en'), alternate('x-default', 'id')]
      : []),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'badry.labs'),
    meta('property', 'og:locale', locale === 'id' ? 'id_ID' : 'en_US'),
    meta('property', 'og:title', title),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', image),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('name', 'twitter:card', 'summary_large_image'),
    // `<` would let a text end the script element.
    `<script type="application/ld+json">${data.replaceAll('<', '\\u003c')}</script>`,
  ].join('')
}

/** What the pages show too: the first content until the first Terbitkan. */
const published = async (kv: KVNamespace) => (await readSnapshot(kv))?.snapshot ?? firstSite

const file = (body: string, type: string) =>
  new Response(body, {
    headers: { 'content-type': type, 'cache-control': 'public, max-age=3600' },
  })

export function withSeo(app: Fetch, kv: KVNamespace) {
  return async (request: Request): Promise<Response> => {
    const { origin, pathname } = new URL(request.url)
    if (pathname === '/sitemap.xml') {
      const apps = (await published(kv)).apps
      return file(sitemap(origin, PAGES, apps), 'application/xml')
    }
    if (pathname === '/robots.txt') return file(robots(origin), 'text/plain; charset=utf-8')

    const response = await app(request)
    const found = findPage(pathname)
    if (!found || !response.headers.get('content-type')?.startsWith('text/html')) return response
    if (response.status !== 200) return response

    const { page, locale } = found
    const snapshot = await published(kv)
    return (
      new HTMLRewriter()
        .on('head > title', {
          element: (title) => void title.setInnerContent(page.text[locale].title),
        })
        // The general one of the root route; the page's own comes with the tags below.
        .on('head > meta[name="description"]', { element: (meta) => void meta.remove() })
        .on('head', {
          element: (head) =>
            void head.append(headTags(origin, page, locale, snapshot), { html: true }),
        })
        .transform(response)
    )
  }
}
