import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { siteKeyProblem } from './check-site-key.ts'

const built = (value?: string) =>
  JSON.stringify({ env: value === undefined ? {} : { TURNSTILE_SITE_KEY: { value } } })

describe('the deploy guard for the Turnstile site key', () => {
  it.each([
    '1x00000000000000000000AA',
    '2x00000000000000000000AB',
    '1x00000000000000000000BB',
    '2x00000000000000000000BB',
    '3x00000000000000000000FF',
  ])('refuses the test key %s', (key) => {
    expect(siteKeyProblem(built(key))).toContain('test key')
  })

  it('refuses a build without a key', () => {
    expect(siteKeyProblem(built())).toContain('no TURNSTILE_SITE_KEY')
    expect(siteKeyProblem(built(''))).toContain('no TURNSTILE_SITE_KEY')
  })

  it('takes a real key', () => {
    expect(siteKeyProblem(built('0x4AAAAAAAExampleKey'))).toBeNull()
  })

  it('runs before web is deployed', () => {
    const web = JSON.parse(
      readFileSync(new URL('../apps/web/package.json', import.meta.url), 'utf8'),
    )
    expect(web.scripts.deploy).toMatch(/^bun \.\.\/\.\.\/scripts\/check-site-key\.ts && cf deploy/)
  })
})
