import { createMiddleware } from 'hono/factory'
import { fail } from '../fail'
import { createAuth } from './auth'

export interface OwnerEnv {
  Bindings: Env
  Variables: { owner: { userId: string; sessionId: string } }
}

const signedOut = () => fail(401, 'unauthorized', 'Sesi kamu habis. Masuk lagi.')

/** The owner's session and the cookies that renew it; `null` for anybody else. */
export async function readSession(env: Env, origin: string, headers: Headers) {
  const { headers: answer, response } = await createAuth(env, origin).api.getSession({
    headers,
    returnHeaders: true,
  })
  return {
    session: response?.user.twoFactorEnabled ? response : null,
    cookies: answer.getSetCookie(),
  }
}

/** Lets the owner in, by the web's cookie or the phone's bearer token. */
export const requireOwner = createMiddleware<OwnerEnv>(async (c, next) => {
  const { origin } = new URL(c.req.url)
  // A browser sends a cookie by itself, also from a sibling subdomain; a bearer token it cannot.
  const changes = !['GET', 'HEAD'].includes(c.req.method)
  if (changes && !c.req.header('authorization') && c.req.header('origin') !== origin) {
    return fail(403, 'forbidden', 'Permintaan ini ditolak.')
  }
  const { session, cookies } = await readSession(c.env, origin, c.req.raw.headers)
  if (!session) return signedOut()
  c.set('owner', { userId: session.user.id, sessionId: session.session.id })
  await next()
  // The session is renewed once a day.
  for (const cookie of cookies) c.header('set-cookie', cookie, { append: true })
})
