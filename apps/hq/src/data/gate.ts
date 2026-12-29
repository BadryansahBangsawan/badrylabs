import { redirect } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest, setResponseHeader } from '@tanstack/react-start/server'
import { type EntrySearch, readWayBack } from '../lib/way-back'

/** Asked once per page load, on the server. In the browser the API itself refuses. */
const askSession = createIsomorphicFn()
  .server(async () => {
    const [{ readSession }, { env }] = await Promise.all([
      import('../server/auth/guard'),
      import('cloudflare:workers'),
    ])
    const { url, headers } = getRequest()
    const { session, cookies } = await readSession(env, new URL(url).origin, headers)
    // The session is renewed once a day, and this may be the only request that sees it happen.
    if (cookies.length > 0) setResponseHeader('set-cookie', cookies)
    // Nobody finds the numbers with the Back button after Keluar.
    setResponseHeader('cache-control', 'private, no-store')
    return {
      signedIn: session !== null,
      hadOne: /session_token=/.test(headers.get('cookie') ?? ''),
    }
  })
  .client(() => null)

/** For `beforeLoad` of every screen behind the sign-in: runs before any loader and any content. */
export async function requireSession({ location }: { location: { href: string } }) {
  if (__HQ_SAMPLES__) return
  const state = await askSession()
  if (!state || state.signedIn) return
  const ke = readWayBack(location.href)
  throw redirect({
    to: '/masuk',
    search: { ...(ke && { ke }), ...(state.hadOne && { alasan: 'habis' as const }) },
  })
}

/** For `beforeLoad` of the sign-in screens: who is in already has nothing to do there. */
export async function skipWhenSignedIn({ search }: { search: EntrySearch }) {
  if (__HQ_SAMPLES__) return
  const state = await askSession()
  if (state?.signedIn) throw redirect({ href: search.ke ?? '/' })
}
