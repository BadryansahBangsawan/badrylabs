import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie, getRequest } from '@tanstack/react-start/server'
import { readCookie } from '../lib/cookie'
import { readBuild } from '../lib/new-version'
import { readAnswer } from './answer'

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/** In the Worker the API is a function call away; the browser goes over the network. */
const send = createIsomorphicFn()
  .server(async (path: string, _init?: RequestInit): Promise<Response> => {
    const [{ api }, { env }] = await Promise.all([
      import('../server/api'),
      import('cloudflare:workers'),
    ])
    const { url, headers } = getRequest()
    const cookie = headers.get('cookie') ?? ''
    return api.fetch(new Request(new URL(path, url), { headers: { cookie } }), env)
  })
  .client((path: string, init?: RequestInit) => fetch(path, init).then(readBuild))

const sampleName = createIsomorphicFn()
  .server(() => getCookie('contoh'))
  .client(() => readCookie(document.cookie, 'contoh'))

async function ask<T>(
  method: Method,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
  key?: string,
) {
  if (__HQ_SAMPLES__) {
    const { sampleAnswer } = await import('./samples')
    return readAnswer<T>(await sampleAnswer(path, sampleName(), Date.now(), method, body))
  }
  return readAnswer<T>(
    await send(path, {
      method,
      signal: signal ?? null,
      ...(body !== undefined && {
        headers: {
          'content-type': 'application/json',
          ...(key && { 'idempotency-key': key }),
        },
        body: JSON.stringify(body),
      }),
    }),
  )
}

/** Every read of the dashboard goes through here. */
export const get = <T>(path: string, signal?: AbortSignal) => ask<T>('GET', path, undefined, signal)

const WRITE_TIMEOUT_MS = 15_000

/** Every write, from the browser only. */
export const write = <T>(
  method: Exclude<Method, 'GET'>,
  path: string,
  body?: object,
  /** `key`: the server does the same key once, however often it is sent. */
  { key, timeoutMs = WRITE_TIMEOUT_MS }: { key?: string; timeoutMs?: number } = {},
) => ask<T>(method, path, body, AbortSignal.timeout(timeoutMs), key)
