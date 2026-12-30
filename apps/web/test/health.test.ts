import { describe, expect, it } from 'vitest'
import { withHealth } from '../src/server/health'

const app = withHealth(async () => new Response('page', { status: 200 }))

describe('GET /health', () => {
  it('returns the version and commit of the build', async () => {
    const response = await app(new Request('https://example.com/health'))
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const body = await response.json<{ version: string; commit: string }>()
    expect(body.version).toBe('0.1.0')
    expect(body.commit).toMatch(/^[0-9a-f]{12}$/)
  })

  it('leaves every other path to the app', async () => {
    const response = await app(new Request('https://example.com/healthy'))
    expect(await response.text()).toBe('page')
  })
})
