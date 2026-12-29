import { expect, test } from './fixtures'

for (const path of ['/', '/ngobrol', '/en/ngobrol', '/nothing-here']) {
  test(`sends the policy with ${path}, also from the edge cache`, async ({ page }) => {
    for (const _ of [1, 2]) {
      const response = await page.goto(path, { waitUntil: 'networkidle' })
      expect(response?.headers()['content-security-policy']).toContain("default-src 'none'")
      expect(response?.headers()['x-content-type-options']).toBe('nosniff')
      // The inline script of the first paint ran.
      await expect(page.locator('html')).toHaveClass(/gerak/)
    }
  })
}

test('keeps static files from being guessed at', async ({ page, request }) => {
  await page.goto('/ngobrol')
  const file = await page.locator('link[rel="stylesheet"]').first().getAttribute('href')
  const response = await request.get(file ?? '')
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
})
