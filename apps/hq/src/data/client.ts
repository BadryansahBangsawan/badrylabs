import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie, getRequest } from '@tanstack/react-start/server'
import { readCookie } from '../lib/cookie'
import { readAnswer } from './answer'

/** In the Worker the API is a function call away; the browser goes over the network. */
const send = createIsomorphicFn()
  .server(async (path: string, _signal?: AbortSignal): Promise<Response> => {
    const [{ api }, { env }] = await Promise.all([
      import('../server/api'),
      import('cloudflare:workers'),
    ])
    const { url, headers } = getRequest()
    const cookie = headers.get('cookie') ?? ''
    return api.fetch(new Request(new URL(path, url), { headers: { cookie } }), env)
  })
  .client((path: string, signal?: AbortSignal) => fetch(path, { signal }))

const sampleName = createIsomorphicFn()
  .server(() => getCookie('contoh'))
  .client(() => readCookie(document.cookie, 'contoh'))

/** Every read of the dashboard goes through here. */
export async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  if (__HQ_SAMPLES__) {
    const { sampleAnswer } = await import('./samples')
    return readAnswer<T>(await sampleAnswer(path, sampleName(), Date.now()))
  }
  return readAnswer<T>(await send(path, signal))
}

const CHANGE_TIMEOUT_MS = 15_000

/** Every change goes through here, only ever from the browser. */
export async function change<T>(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: object,
): Promise<T> {
  if (__HQ_SAMPLES__) {
    const { sampleChange } = await import('./care-samples')
    return readAnswer<T>(await sampleChange(path, body, sampleName()))
  }
  const response = await fetch(path, {
    method,
    ...(body && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(CHANGE_TIMEOUT_MS),
  })
  return readAnswer<T>(response)
}
