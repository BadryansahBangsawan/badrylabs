/**
 * Errors of the public site go to hq over the service binding: the ones `client/main.ts` sends to
 * `/api/errors`, and the ones of this Worker.
 */
import { ErrorReport, type SiteErrorReport } from '@badrylabs/contract'
import { visitorHeaders } from './hq'
import { notFound } from './not-found'

type Fetch = (request: Request) => Response | Promise<Response>

export interface ErrorOptions {
  hq: Fetcher
  keep: (work: Promise<unknown>) => void
}

const LIMIT = 4 * 1024

function forward(options: ErrorOptions, request: Request, report: SiteErrorReport) {
  options.keep(
    options.hq
      .fetch('https://hq/api/public/errors', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...visitorHeaders(request) },
        body: JSON.stringify(report),
        signal: AbortSignal.timeout(5000),
      })
      // Never reported itself: that would come back here.
      .catch(() => console.warn(JSON.stringify({ message: 'error_not_recorded' }))),
  )
}

function fromServer(options: ErrorOptions, request: Request, error: unknown) {
  // Only the name and the place: a message can carry what the visitor sent.
  const { name = 'Error', stack = '' } = (error ?? {}) as Partial<Error>
  const [, file = '', line = '0'] = /([^\s()/]+):(\d+):\d+\)?$/m.exec(stack) ?? []
  console.error(JSON.stringify({ message: 'unhandled', name }))
  forward(options, request, {
    side: 'server',
    message: name,
    script: `/${file}`,
    line: Number(line),
    path: new URL(request.url).pathname,
    version: `${__APP_VERSION__}+${__APP_COMMIT__}`,
  })
}

async function fromBrowser(options: ErrorOptions, request: Request) {
  if (request.method !== 'POST' || request.headers.get('sec-fetch-site') === 'cross-site') {
    return notFound()
  }
  if (Number(request.headers.get('content-length')) <= LIMIT) {
    const text = await request.text()
    const report = ErrorReport.safeParse(parsed(text)).data
    if (report && text.length <= LIMIT) {
      forward(options, request, { ...report, side: 'browser' })
    }
  }
  // A beacon reads no answer.
  return new Response(null, { status: 204 })
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function withErrors(app: Fetch, options: ErrorOptions) {
  return async (request: Request): Promise<Response> => {
    if (new URL(request.url).pathname === '/api/errors') return fromBrowser(options, request)
    try {
      const response = await app(request)
      // A page that failed to render answers 500 without throwing.
      if (
        response.status === 500 &&
        response.headers.get('content-type')?.startsWith('text/html')
      ) {
        fromServer(options, request, { name: 'HTTP 500' })
      }
      return response
    } catch (error) {
      fromServer(options, request, error)
      return Response.json(
        { error: { code: 'internal', message: 'Ada yang rusak di server. Coba lagi.' } },
        { status: 500 },
      )
    }
  }
}
