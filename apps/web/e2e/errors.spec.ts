import { expect, test } from '@playwright/test'

test('sends an error of its own script once, without the query or what was quoted', async ({
  page,
}) => {
  const sent: unknown[] = []
  await page.route('**/api/errors', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({ status: 204 })
  })
  await page.route('**/rusak.js*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `function rusak() { throw new TypeError('"rahasia" rusak') }
setTimeout(rusak); setTimeout(rusak); Promise.reject(new RangeError('janji'))`,
    }),
  )
  await page.goto('/?nama=rahasia', { waitUntil: 'networkidle' })
  await page.addScriptTag({ url: '/rusak.js?token=rahasia' })
  await expect.poll(() => sent.length).toBe(2)
  await page.waitForTimeout(200)
  expect(sent).toContainEqual({
    message: 'TypeError: "…" rusak',
    script: '/rusak.js',
    line: 1,
    path: '/',
    version: expect.stringMatching(/^\d+\.\d+\.\d+\+\w+$/),
  })
  expect(sent).toHaveLength(2)
  expect(JSON.stringify(sent)).not.toContain('rahasia')
})

test('stands without its later script after a deploy, and does not reload', async ({ page }) => {
  let loads = 0
  page.on('load', () => loads++)
  // What an old tab meets: the files of its build are gone.
  await page.route('**/assets/motion*.js', (route) => route.fulfill({ status: 404 }))
  const asked = page.waitForRequest('**/assets/motion*.js')
  await page.goto('/')
  await asked
  await expect(page.locator('html')).not.toHaveClass(/buka|siaga/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.waitForTimeout(500)
  expect(loads).toBe(1)
})
