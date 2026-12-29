import { ApiError } from '@badrylabs/contract'
import { describe, expect, it } from 'vitest'
import { withErrorShape } from '../src/server/not-found'

const missing = () =>
  new Response('<p>Halaman ini tidak ada.</p>', {
    status: 404,
    headers: { 'content-type': 'text/html' },
  })

const ask = (accept: string) => new Request('https://example.com/nope', { headers: { accept } })

describe('unknown routes', () => {
  it('answer a program with the error shape and 404', async () => {
    const response = await withErrorShape(missing)(ask('*/*'))
    expect(response.status).toBe(404)
    expect(ApiError.parse(await response.json()).error.code).toBe('not_found')
  })

  it('keep the 404 page for a browser', async () => {
    const response = await withErrorShape(missing)(ask('text/html,application/xhtml+xml'))
    expect(response.status).toBe(404)
    expect(await response.text()).toContain('Halaman ini tidak ada.')
  })

  it('keep the error an API route already chose', async () => {
    const own = Response.json(
      { error: { code: 'not_found', message: 'Cerita tidak ada.' } },
      {
        status: 404,
      },
    )
    const response = await withErrorShape(() => own)(ask('*/*'))
    expect(await response.json()).toMatchObject({ error: { message: 'Cerita tidak ada.' } })
  })
})
