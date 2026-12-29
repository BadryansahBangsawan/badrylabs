import { PublicVisit } from '@badrylabs/contract'
import { findPage } from '../seo/pages'
import { visitorHeaders } from './hq'
import { notFound } from './not-found'

type Fetch = (request: Request) => Response | Promise<Response>

export interface VisitOptions {
  hq: Fetcher
  keep: (work: Promise<unknown>) => void
}

/** A visit that cannot be counted is dropped: it never slows or breaks a page. */
function report(options: VisitOptions, request: Request, visit: PublicVisit) {
  options.keep(
    options.hq
      .fetch('https://hq/api/public/visits', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...visitorHeaders(request) },
        body: JSON.stringify(visit),
        signal: AbortSignal.timeout(5000),
      })
      .catch(() => console.warn(JSON.stringify({ message: 'visit_not_counted' }))),
  )
}

/**
 * Counts page views on the server, so they need no script, and takes the clicks that
 * `client/clicks.ts` sends to `/api/visits`.
 */
export function withVisits(app: Fetch, options: VisitOptions) {
  return async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url)
    if (pathname === '/api/visits') {
      if (request.method !== 'POST' || request.headers.get('sec-fetch-site') === 'cross-site') {
        return notFound()
      }
      const click = PublicVisit.safeParse(await request.json().catch(() => null))
      if (click.success && click.data.type === 'click') report(options, request, click.data)
      return new Response(null, { status: 204 })
    }

    const response = await app(request)
    const found = findPage(pathname)
    if (
      found &&
      request.method === 'GET' &&
      response.status === 200 &&
      !request.headers.get('sec-purpose')?.includes('prefetch')
    ) {
      // hq knows a page by its Indonesian path, with `/en` before it for the English one.
      const { path } = found.page
      report(options, request, {
        type: 'view',
        path: found.locale === 'id' ? path : `/en${path === '/' ? '' : path}`,
      })
    }
    return response
  }
}
