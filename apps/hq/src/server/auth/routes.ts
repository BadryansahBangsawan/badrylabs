import { Hono } from 'hono'
import { fail } from '../fail'
import { notFound } from '../not-found'
import { createAuth } from './auth'

/**
 * Everything of the sign-in library that is served. The rest (sign-up, password change,
 * switching the second step off, its session list with raw tokens) does not exist here.
 */
const PATHS = new Set([
  '/api/auth/sign-in/email',
  '/api/auth/two-factor/verify-totp',
  '/api/auth/two-factor/verify-backup-code',
  '/api/auth/sign-out',
])

/** The library's answer in the error shape of the API, keeping its cookies. */
async function shaped(response: Response): Promise<Response> {
  if (response.ok) return response
  const headers = new Headers()
  for (const cookie of response.headers.getSetCookie()) headers.append('set-cookie', cookie)
  const { code = '' } = (await response.json().catch(() => ({}))) as { code?: string }

  if (response.status === 429) {
    headers.set('retry-after', response.headers.get('x-retry-after') ?? '900')
    return fail(429, 'rate_limited', 'Terlalu sering. Coba lagi sebentar.', undefined, headers)
  }
  if (code === 'INVALID_EMAIL_OR_PASSWORD' || code === 'INVALID_EMAIL') {
    return fail(401, 'unauthorized', 'Email atau kata sandi salah.', 'password', headers)
  }
  if (code === 'INVALID_CODE' || code === 'INVALID_BACKUP_CODE') {
    return fail(401, 'unauthorized', 'Kodenya salah atau sudah lewat.', 'code', headers)
  }
  if (code === 'INVALID_TWO_FACTOR_COOKIE' || code === 'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE') {
    return fail(401, 'unauthorized', 'Masuk lagi dari awal.', undefined, headers)
  }
  if (response.status === 403) {
    return fail(403, 'forbidden', 'Permintaan ini ditolak.', undefined, headers)
  }
  if (response.status >= 500) {
    return fail(500, 'internal', 'Ada yang rusak di server. Coba lagi.', undefined, headers)
  }
  return fail(400, 'invalid_request', 'Ada isian yang belum pas.', undefined, headers)
}

export const authRoutes = new Hono<{ Bindings: Env }>()

authRoutes.all('*', async (c) => {
  const url = new URL(c.req.url)
  if (c.req.method !== 'POST' || !PATHS.has(url.pathname)) return notFound()
  const auth = createAuth(c.env, url.origin, c.req.header('x-request-id'))
  // For a signed-in caller the library skips its attempt limits, which would let a stolen
  // session try codes until one fits.
  if (url.pathname.includes('/two-factor/')) {
    const session = await auth.api.getSession({ headers: c.req.raw.headers })
    if (session) return fail(400, 'invalid_request', 'Kamu sudah masuk.')
  }
  return shaped(await auth.handler(c.req.raw))
})
