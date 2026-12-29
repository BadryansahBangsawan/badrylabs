import { expect, test } from './fixtures'

// Who is signed in already is sent home.
test.use({ storageState: { cookies: [], origins: [] } })

test('sends an error of its own script once, also before anybody signed in', async ({ page }) => {
  const sent: unknown[] = []
  await page.route('**/api/errors', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({ status: 204 })
  })
  await page.route('**/rusak.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `function rusak() { throw new TypeError('rusak') }
setTimeout(rusak); setTimeout(rusak)`,
    }),
  )
  await page.goto('/masuk', { waitUntil: 'networkidle' })
  await page.addScriptTag({ url: '/rusak.js' })
  await expect.poll(() => sent.length).toBe(1)
  await page.waitForTimeout(200)
  expect(sent).toMatchObject([
    { message: 'TypeError: rusak', script: '/rusak.js', line: 1, path: '/masuk' },
  ])
})
