import type { Page } from '@playwright/test'
import { SampleSite } from '../../src/data/samples-site'
import { expect, test } from './fixtures'

/** The situs screen on invented data, answered by a server that names `build`. */
async function open(page: Page, build: () => string | undefined) {
  const site = new SampleSite(undefined, Date.now())
  await page.route('**/api/v1/**', (route) => {
    const request = route.request()
    const { pathname, search } = new URL(request.url())
    const answer = site.answer(request.method(), pathname + search, undefined, Date.now())
    const served = build()
    return route.fulfill({
      status: answer.status,
      json: answer.json,
      headers: served ? { 'x-build': served } : {},
    })
  })
  await page.goto('/situs', { waitUntil: 'networkidle' })
  await expect(page.getByRole('heading', { name: 'Aplikasi di situs' })).toBeVisible()
}

/** Marks the document, so a full load can be told from a change of screen. */
const mark = (page: Page) => page.evaluate(() => Object.assign(window, { same: true }))
const marked = (page: Page) => page.evaluate(() => 'same' in window)
const go = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Menu utama' }).getByRole('link', { name }).click()

test('loads a newer build at the next screen', async ({ page }) => {
  await open(page, () => 'another-build')
  await mark(page)
  await go(page, 'Pengguna')
  await expect(page).toHaveURL('/pengguna')
  await expect.poll(() => marked(page)).toBe(false)
})

test('changes screens without loading when the build is the same', async ({ page }) => {
  await open(page, () => undefined)
  await mark(page)
  await go(page, 'Pengguna')
  await expect(page.getByRole('heading', { name: 'Pengguna' })).toBeVisible()
  expect(await marked(page)).toBe(true)
})

test('reloads once when the file of a screen is gone, and not again', async ({ page }) => {
  let loads = 0
  page.on('load', () => loads++)
  await page.route('**/assets/pengguna-*.js', (route) => route.fulfill({ status: 404 }))
  await open(page, () => undefined)
  await go(page, 'Pengguna')
  // The first load, and one more for the missing file.
  await expect.poll(() => loads).toBe(2)
  await page.waitForTimeout(2000)
  expect(loads).toBe(2)
})
