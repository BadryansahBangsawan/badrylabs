/**
 * The security headers of every answer of the Worker. They are added outside the edge cache, so a
 * page from the cache carries the same ones. Static files get theirs from `public/_headers`.
 */
import { beforePaint } from '../shell/before-paint'

type Fetch = (request: Request) => Response | Promise<Response>

// https://developers.cloudflare.com/turnstile/reference/content-security-policy/
const TURNSTILE = 'https://challenges.cloudflare.com'

async function policy(): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(beforePaint))
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)))
  return [
    "default-src 'none'",
    `script-src 'self' 'sha256-${hash}' ${TURNSTILE}`,
    "style-src 'self'",
    // The scenes colour single elements with `style` attributes.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self'",
    "manifest-src 'self'",
    "connect-src 'self'",
    `frame-src ${TURNSTILE}`,
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export function withSecurityHeaders(app: Fetch) {
  let built: Promise<string> | undefined
  return async (request: Request): Promise<Response> => {
    built ??= policy()
    const [response, csp] = await Promise.all([app(request), built])
    const copy = new Response(response.body, response)
    copy.headers.set('content-security-policy', csp)
    copy.headers.set('referrer-policy', 'strict-origin-when-cross-origin')
    copy.headers.set(
      'permissions-policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    )
    copy.headers.set('x-content-type-options', 'nosniff')
    return copy
  }
}
