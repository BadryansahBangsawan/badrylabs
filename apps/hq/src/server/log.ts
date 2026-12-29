import { tellOwner } from './errors/report'
import { fail } from './fail'

type Level = 'info' | 'warn' | 'error' | 'debug' | 'success'

const SECRETS = [
  // Email addresses.
  /[^\s/"'<>]+(@|%40)[^\s/"'<>]+\.[a-z]{2,}/gi,
  // Phone numbers.
  /(\+|\b)\d[\d\s.-]{7,}\d\b/g,
  // Tokens, hashes and keys.
  /[A-Za-z0-9_+=%.-]{24,}/g,
]

export const redact = (text: string) =>
  SECRETS.reduce((clean, pattern) => clean.replace(pattern, '[redacted]'), text)

/** One JSON object per line, which Workers Logs indexes by field. */
export function log(level: Level, message: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, message, ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

/** The name and the place of an error. Its message can carry the values of a failed query. */
export function logError(error: unknown, fields: Record<string, unknown>) {
  const { name, stack = '' } = error instanceof Error ? error : new Error()
  const at = stack.split('\n').filter((line) => /^\s+at /.test(line))
  log('error', 'error', { ...fields, name, stack: at.join('\n') })
}

export const internalError = () => fail(500, 'internal', 'Ada yang rusak di server. Coba lagi.')

/** For `onError` of the Hono apps, which would otherwise print the whole error. */
export function onError(
  error: Error,
  c: { env?: unknown; req: { path: string; header(name: string): string | undefined } },
) {
  // Hono's own refusals, such as a body that is no JSON, bring their answer along.
  if ('getResponse' in error) return (error.getResponse as () => Response)()
  logError(error, { requestId: c.req.header('x-request-id') })
  tellOwner(error, c.req.path, c.env as Env | undefined)
  return internalError()
}

type Fetch = (request: Request) => Response | Promise<Response>

/** One line per request, under an id that the answer carries as `x-request-id`. */
export function withRequestLog(app: Fetch) {
  return async (request: Request): Promise<Response> => {
    const requestId = crypto.randomUUID()
    const headers = new Headers(request.headers)
    headers.set('x-request-id', requestId)
    const fields = {
      requestId,
      method: request.method,
      // Never the query: a search can be a name or an address.
      path: redact(new URL(request.url).pathname),
    }
    const started = Date.now()
    let answer: Response
    try {
      answer = await app(new Request(request, { headers }))
    } catch (error) {
      logError(error, fields)
      tellOwner(error, fields.path)
      answer = internalError()
    }
    // A page that failed to render answers 500 without throwing.
    if (answer.status === 500 && answer.headers.get('content-type')?.startsWith('text/html')) {
      tellOwner({ name: 'HTTP 500' }, fields.path)
    }
    log(answer.status >= 500 ? 'error' : 'info', 'request', {
      ...fields,
      status: answer.status,
      ms: Date.now() - started,
    })
    const response = new Response(answer.body, answer)
    response.headers.set('x-request-id', requestId)
    return response
  }
}
