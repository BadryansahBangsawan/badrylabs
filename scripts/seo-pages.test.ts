import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { localePath, PAGES } from '../apps/web/src/seo/pages'

const web = join(import.meta.dirname, '../apps/web')

/** The files that would serve `path` in TanStack Router. */
const routes = (path: string) => {
  const name = path.slice(1)
  const files = name ? [name, `${name}/index`, name.replace('/', '.')] : ['index']
  if (name === 'en') files.push('en/index', 'en.index')
  return files.some((file) => existsSync(join(web, 'src/routes', `${file}.tsx`)))
}

describe.each(PAGES)('$path', (page) => {
  it.each(['id', 'en'] as const)('is marked live in %s exactly when its route exists', (locale) => {
    expect(page.live[locale]).toBe(routes(localePath(page.path, locale)))
  })

  it.each(['id', 'en'] as const)('has an Open Graph picture of 1200 by 630 in %s', (locale) => {
    const png = readFileSync(
      join(web, 'public/og', `${page.path.slice(1) || 'home'}-${locale}.png`),
    )
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
  })
})
