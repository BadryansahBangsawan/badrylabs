import { createMiddleware } from 'hono/factory'
import { fail } from '../fail'
import { createAuth } from './auth'

export interface OwnerEnv {
  Bindings: Env
  Variables: { owner: { userId: string; sessionId: string } }
}

const signedOut = () => fail(401, 'unauthorized', 'Sesi kamu habis. Masuk lagi.')

/** Lets the owner in, by the web's cookie or the phone's bearer token. */
export const requireOwner = createMiddleware<OwnerEnv>(async (c, next) => {
  const { origin } = new URL(c.req.url)
  // A browser sends a cookie by itself, also from a sibling subdomain; a bearer token it cannot.
  const changes = !['GET', 'HEAD'].includes(c.req.method)
  if (changes && !c.req.header('authorization') && c.req.header('origin') !== origin) {
    return fail(403, 'forbidden', 'Permintaan ini ditolak.')
  }
  const { headers, response } = await createAuth(c.env, origin).api.getSession({
    headers: c.req.raw.headers,
    returnHeaders: true,
  })
  if (!response?.user.twoFactorEnabled) return signedOut()
  c.set('owner', { userId: response.user.id, sessionId: response.session.id })
  await next()
  // The session is renewed once a day.
  for (const cookie of headers.getSetCookie()) c.header('set-cookie', cookie, { append: true })
})
