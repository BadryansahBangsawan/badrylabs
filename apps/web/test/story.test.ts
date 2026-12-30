import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { PublicStoryReceipt } from '@badrylabs/contract'
import { createDb, schema } from '@badrylabs/db'
import { beforeAll, expect, it } from 'vitest'
import { sendStory } from '../src/server/hq'

beforeAll(() => applyD1Migrations(env.HQ_DB, env.TEST_MIGRATIONS))

// env.HQ is web's real service binding; behind it runs hq's entrypoint on hq's database.
it('posts a story over the service binding into the database of hq', async () => {
  const receipt = await sendStory(
    env.HQ,
    new Request('https://badrylabs.com/ngobrol'),
    {
      text: 'Halo, saya mau tanya soal CatatKerja.',
      name: 'Budi',
      contact: '+62 812 0000 0000',
      locale: 'id',
      turnstileToken: 'token',
    },
    'web-key-1',
  )

  const { id } = PublicStoryReceipt.parse(receipt)
  expect(await createDb(env.HQ_DB).select().from(schema.stories)).toMatchObject([
    { id, name: 'Budi', contact: '+62 812 0000 0000' },
  ])
})
