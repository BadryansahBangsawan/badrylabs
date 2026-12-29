import { describe, expect, it } from 'vitest'
import { openApiDocument } from '../src/openapi'
import { PushData } from '../src/push'

const components = () =>
  (openApiDocument() as { components: { schemas: Record<string, { enum?: string[] }> } }).components
    .schemas

describe('the data of a push', () => {
  it('is in openapi.json with every kind', () => {
    expect(components().PushData).toBeDefined()
    expect(components().PushKind?.enum).toEqual(
      expect.arrayContaining(['server_down', 'errors_up', 'job_failed', 'security', 'new_story']),
    )
  })

  it('takes no field beyond the ones listed', () => {
    const data = { kind: 'new_story', title: 'Cerita baru masuk', body: '', storyId: 'a' }
    expect(PushData.safeParse(data).success).toBe(true)
    expect(PushData.safeParse({ ...data, contact: '0812' }).success).toBe(false)
  })
})
