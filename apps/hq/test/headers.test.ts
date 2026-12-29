import { describe, expect, it } from 'vitest'
import { NONCE_HEADER, withSecurityHeaders } from '../src/server/security'

async function get(sent?: string) {
  let seen = ''
  const app = withSecurityHeaders((request) => {
    seen = request.headers.get(NONCE_HEADER) ?? ''
    return new Response('ok')
  })
  const headers = sent ? { [NONCE_HEADER]: sent } : undefined
  const response = await app(new Request('https://hq.example/', { headers }))
  return { response, seen, csp: response.headers.get('content-security-policy') ?? '' }
}

describe('security headers of hq', () => {
  it('names only its own origin and the nonce the page was drawn with', async () => {
    const { csp, seen, response } = await get()
    expect(seen).toHaveLength(24)
    expect(csp).toContain(`script-src 'self' 'nonce-${seen}';`)
    expect(csp).toContain("default-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('https:')
    expect(response.headers.get('referrer-policy')).toBe('same-origin')
    expect(response.headers.get('permissions-policy')).toContain('camera=()')
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('makes a new nonce each time and ignores one the visitor sends', async () => {
    const [first, second] = [await get('guessed'), await get('guessed')]
    expect(first.seen).not.toBe('guessed')
    expect(second.seen).not.toBe(first.seen)
  })
})
