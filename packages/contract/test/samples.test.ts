import { describe, expect, it } from 'vitest'
import { ApiError } from '../src/common'
import { type Endpoint, endpoints, type OperationId } from '../src/endpoints'
import { samples } from '../src/samples'

const all = Object.entries(endpoints) as [OperationId, Endpoint][]
type Variants = Partial<Record<'normal' | 'empty' | 'long' | 'error' | 'app', unknown>>
const of = (id: OperationId) => (samples as Record<string, Variants>)[id] ?? {}

const lists: OperationId[] = [
  'getOverview',
  'listStories',
  'getSite',
  'getAlerts',
  'listSessions',
  'getHistory',
  'listAccounts',
  'listOrganizations',
  'opsAccounts',
  'opsOrganizations',
]

describe('samples', () => {
  it.each(all)('%s has a normal and an error sample', (id) => {
    const variants = of(id)
    expect(ApiError.safeParse(variants.error).success).toBe(true)
    if ((endpoints[id] as Endpoint).response) expect(variants.normal).toBeDefined()
  })

  it.each(lists)('%s also has an empty and a long-name sample', (id) => {
    expect(of(id).empty).toBeDefined()
    expect(of(id).long).toBeDefined()
  })

  it.each(all)('every sample of %s matches its schema', (id, endpoint) => {
    for (const [variant, value] of Object.entries(of(id))) {
      const schema = variant === 'error' ? ApiError : endpoint.response
      // Strict: a field the schema does not know would be dropped, and the comparison would fail.
      expect(schema?.parse(value), variant).toEqual(value)
    }
  })
})
