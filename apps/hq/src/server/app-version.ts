/**
 * The oldest Android app hq still serves. The app sends its `versionCode` as `X-App-Version`;
 * the web sends none and is never refused.
 */
import type { ApiError } from '@badrylabs/contract'
import { createMiddleware } from 'hono/factory'

/** Raise it when an older build can no longer work with this server. */
export const MIN_APP_VERSION = 1

export const STORE_URL = 'https://play.google.com/store/apps/details?id=com.badrylabs.hq'

/** Leaving must always work, so an old app can stop its own push messages. */
const ALWAYS = new Set(['POST /api/auth/sign-out', 'DELETE /api/v1/devices'])

export const requireCurrentApp = createMiddleware(async (c, next) => {
  const version = c.req.header('x-app-version')
  if (!(Number(version ?? Number.NaN) < MIN_APP_VERSION)) return next()
  if (ALWAYS.has(`${c.req.method} ${c.req.path}`)) return next()
  return Response.json(
    {
      error: { code: 'upgrade_required', message: 'Perbarui dulu aplikasinya di Play Store.' },
    } satisfies ApiError,
    // Beside the body, so the one error shape stays as it is.
    { status: 426, headers: { link: `<${STORE_URL}>; rel="latest-version"` } },
  )
})
