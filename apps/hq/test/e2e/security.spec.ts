import { expect, test } from './fixtures'

// Who is signed in already is sent home.
test.use({ storageState: { cookies: [], origins: [] } })

test('runs its scripts under the policy and hydrates', async ({ page }) => {
  const response = await page.goto('/masuk', { waitUntil: 'networkidle' })
  const csp = response?.headers()['content-security-policy'] ?? ''
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+';/)
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1]
  const scripts = await page.locator('script').evaluateAll((all) => all.map((s) => s.nonce))
  expect(scripts.length).toBeGreaterThan(0)
  expect(new Set(scripts)).toEqual(new Set([nonce]))
  // Only a hydrated form answers without a request.
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Emailnya belum diisi')
})

test('keeps static files from being guessed at', async ({ page, request }) => {
  await page.goto('/masuk')
  const file = await page.locator('link[rel="stylesheet"]').first().getAttribute('href')
  const response = await request.get(file ?? '')
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
})
