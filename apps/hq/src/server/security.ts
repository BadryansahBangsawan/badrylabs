/** The security headers of hq: its own files only, inline scripts by the nonce of this answer. */

type Fetch = (request: Request) => Response | Promise<Response>

/** Carries the nonce to the renderer, see `router.tsx`. A visitor's own value is replaced. */
export const NONCE_HEADER = 'x-csp-nonce'

const policy = (nonce: string) =>
  [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self'",
    // Charts and figures are placed with `style` attributes.
    "style-src-attr 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self'",
    "manifest-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join('; ')

export function withSecurityHeaders(app: Fetch) {
  return async (request: Request): Promise<Response> => {
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))))
    const headers = new Headers(request.headers)
    headers.set(NONCE_HEADER, nonce)
    const response = await app(new Request(request, { headers }))
    const copy = new Response(response.body, response)
    copy.headers.set('content-security-policy', policy(nonce))
    // Not `no-referrer`: with it a form post says `Origin: null`, which the guard refuses.
    copy.headers.set('referrer-policy', 'same-origin')
    copy.headers.set(
      'permissions-policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    )
    copy.headers.set('x-content-type-options', 'nosniff')
    return copy
  }
}
