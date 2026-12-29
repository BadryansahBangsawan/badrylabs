import { describe, expect, it } from 'vitest'
import { api } from '../src/server/api'

describe('API under /api', () => {
  it('answers an unknown path itself, as JSON with 404', async () => {
    const response = await api.request('/api/nope')
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({
      error: { code: 'not_found', message: 'Alamat ini tidak ada.' },
    })
  })
})
