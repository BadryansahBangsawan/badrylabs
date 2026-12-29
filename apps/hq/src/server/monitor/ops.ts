import type { Target } from './targets'

export const TIMEOUT_MS = 5000

export interface Answer {
  status: number | null
  body: unknown
  ms: number
  /** `timeout`, `network` or `http <status>`; never a message that could carry an address. */
  error: string | null
}

/** One `GET /api/ops/v1/...`, bounded in time also when the other side ignores the abort. */
export const getOps = (target: Target, path: string, timeout = TIMEOUT_MS): Promise<Answer> =>
  callOps(target, path, {}, timeout)

export async function callOps(
  target: Target,
  path: string,
  init: { method?: string; headers?: Record<string, string>; body?: string },
  timeout: number,
): Promise<Answer> {
  const started = Date.now()
  const abort = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abort.abort()
      reject(new Error('timeout'))
    }, timeout)
  })
  const request = async () => {
    const response = await target.service.fetch(`https://ops/api/ops/v1/${path}`, {
      ...init,
      headers: { ...init.headers, authorization: `Bearer ${target.secret}` },
      signal: abort.signal,
    })
    const body = await response.json().catch(() => null)
    const error = response.ok ? null : `http ${response.status}`
    return { status: response.status, body, error }
  }
  try {
    const answer = await Promise.race([request(), expired])
    return { ...answer, ms: Date.now() - started }
  } catch {
    const error = abort.signal.aborted ? 'timeout' : 'network'
    return { status: null, body: null, error, ms: Date.now() - started }
  } finally {
    clearTimeout(timer)
  }
}
