import { describe, expect, it } from 'vitest'
import { withoutWww } from '../src/server/www'

const ask = (url: string) => withoutWww(() => new Response('page'))(new Request(url))

describe('www', () => {
  it('leads to the same page without it', async () => {
    const response = await ask('https://www.badrylabs.com/en/awet?a=1')
    expect(response.status).toBe(301)
    expect(response.headers.get('location')).toBe('https://badrylabs.com/en/awet?a=1')
  })

  it('leaves every other address alone', async () => {
    expect(await (await ask('https://badrylabs.com/')).text()).toBe('page')
    expect(await (await ask('http://localhost:3000/')).text()).toBe('page')
  })
})
