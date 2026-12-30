import { findPage } from '../seo/pages'
import { readSnapshot } from './snapshot'

type Fetch = (request: Request) => Response | Promise<Response>

export interface EdgeOptions {
  kv: KVNamespace
  cache: Cache
  /** A deploy changes the HTML too, so what names it is part of the key. */
  build: string
  keep: (work: Promise<unknown>) => void
}

async function shortHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest, 0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The browser asks again each time; the edge answers until the snapshot or the code changes. */
function forBrowser(response: Response): Response {
  const copy = new Response(response.body, response)
  copy.headers.set('cache-control', 'public, max-age=0, must-revalidate')
  return copy
}

/** Keeps rendered pages at the edge, under a key that names the published snapshot. */
export function withEdgeCache(app: Fetch, options: EdgeOptions) {
  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url)
    if (request.method !== 'GET' || !findPage(url.pathname)) return app(request)

    const published = await readSnapshot(options.kv)
    const version = published
      ? `${published.snapshot.version}-${await shortHash(published.raw)}`
      : '0'
    // The visitor's query string is dropped: no page depends on it.
    const key = new Request(
      `${url.origin}${url.pathname}?snapshot=${version}&build=${options.build}`,
    )
    const hit = await options.cache.match(key)
    if (hit) return forBrowser(hit)

    const response = await app(request)
    const personal = /no-store|private/.test(response.headers.get('cache-control') ?? '')
    if (response.status !== 200 || personal || response.headers.has('set-cookie')) return response
    const stored = response.clone()
    stored.headers.set('cache-control', 'public, s-maxage=86400')
    options.keep(options.cache.put(key, stored))
    return forBrowser(response)
  }
}
