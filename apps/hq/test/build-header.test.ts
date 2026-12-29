import { describe, expect, it } from 'vitest'
import { withBuildHeader } from '../src/server/build-header'

describe('every answer of hq', () => {
  it('names the build and keeps the rest', async () => {
    const app = withBuildHeader(() => new Response('ok', { status: 201, headers: { a: 'b' } }))
    const response = await app(new Request('https://hq.test/api/v1/site'))
    expect(response.headers.get('x-build')).toBe(__APP_COMMIT__)
    expect(response.headers.get('a')).toBe('b')
    expect(response.status).toBe(201)
    expect(await response.text()).toBe('ok')
  })
})
