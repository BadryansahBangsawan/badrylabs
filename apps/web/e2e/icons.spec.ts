import { expect, test } from '@playwright/test'

test('names icons and a manifest that exist', async ({ page, request }) => {
  await page.goto('/')
  const links = page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')
  await expect(links).toHaveCount(4)
  for (const link of await links.all()) {
    const response = await request.get((await link.getAttribute('href')) as string)
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toMatch(/^(image\/|application\/manifest\+json)/)
  }
})
