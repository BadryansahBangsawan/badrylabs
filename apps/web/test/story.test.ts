import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { PublicStoryReceipt } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, expect, it } from 'vitest'
import { sendStory } from '../src/server/hq'

beforeAll(() => applyD1Migrations(env.HQ_DB, env.TEST_MIGRATIONS))

// env.HQ is web's real service binding; behind it runs hq's entrypoint on hq's database.
it('posts a story over the service binding into the database of hq', async () => {
  const request = new Request('https://badrylabs.com/api/stories', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': 'web-1' },
    body: JSON.stringify({
      text: 'Halo, saya mau tanya soal CatatKerja.',
      name: 'Budi',
      contact: '+62 812 0000 0000',
      locale: 'id',
      turnstileToken: 'token',
    }),
  })

  const response = await sendStory(env.HQ, request)

  expect(response.status).toBe(201)
  const { id } = PublicStoryReceipt.parse(await response.json())
  expect(await createDb(env.HQ_DB).select().from(schema.stories)).toMatchObject([
    { id, name: 'Budi', contact: '+62 812 0000 0000' },
  ])
})
