import { SITE_PATHS } from '@badrylabs/contract'
import { expect, it } from 'vitest'
import { PAGES } from '../src/seo/pages'

it('describes exactly the public pages hq counts', () => {
  expect(PAGES.map((page) => page.path)).toEqual([...SITE_PATHS])
})
