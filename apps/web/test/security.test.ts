import { describe, expect, it } from 'vitest'
import { withSecurityHeaders } from '../src/server/security'
import { beforePaint } from '../src/shell/before-paint'

const page = () => new Response('<p>Halo</p>', { headers: { 'content-type': 'text/html' } })
const get = () => withSecurityHeaders(page)(new Request('https://example.com/'))

const directives = async () =>
  Object.fromEntries(
    ((await get()).headers.get('content-security-policy') ?? '').split('; ').map((part) => {
      const [name, ...sources] = part.split(' ')
      return [name, sources]
    }),
  )

describe('security headers', () => {
  it('allows its own files, the one inline script and Turnstile, and nothing else', async () => {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(beforePaint))
    const hash = btoa(String.fromCharCode(...new Uint8Array(digest)))
    expect(await directives()).toEqual({
      'default-src': ["'none'"],
      'script-src': ["'self'", `'sha256-${hash}'`, 'https://challenges.cloudflare.com'],
      'style-src': ["'self'"],
      'style-src-attr': ["'unsafe-inline'"],
      'img-src': ["'self'"],
      'font-src': ["'self'"],
      'manifest-src': ["'self'"],
      'connect-src': ["'self'"],
      'frame-src': ['https://challenges.cloudflare.com'],
      'form-action': ["'self'"],
      'base-uri': ["'none'"],
      'frame-ancestors': ["'none'"],
    })
  })

  it('sets the other headers and keeps the answer', async () => {
    const response = await get()
    expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(response.headers.get('permissions-policy')).toContain('geolocation=()')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('content-type')).toBe('text/html')
    expect(await response.text()).toBe('<p>Halo</p>')
  })
})
