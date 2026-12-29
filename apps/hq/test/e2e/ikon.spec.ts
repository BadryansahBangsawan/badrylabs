import { expect, test } from '@playwright/test'

test('colours the browser like the page in every theme', async ({ page, context, baseURL }) => {
  const colors = () =>
    page
      .locator('meta[name="theme-color"]')
      .evaluateAll((all) =>
        all.map((meta) => [meta.getAttribute('content'), meta.getAttribute('media') ?? '']),
      )
  await page.goto('/masuk', { waitUntil: 'networkidle' })
  expect(await colors()).toEqual([
    ['#ffffff', '(prefers-color-scheme: light)'],
    ['#0c0d0e', '(prefers-color-scheme: dark)'],
  ])
  for (const [theme, color] of [
    ['light', '#ffffff'],
    ['dark', '#0c0d0e'],
  ] as const) {
    await context.addCookies([{ name: 'theme', value: theme, url: baseURL as string }])
    await page.goto('/masuk', { waitUntil: 'networkidle' })
    expect(await colors()).toEqual([[color, '']])
  }
})

test('names icons and a manifest that exist', async ({ page, request }) => {
  await page.goto('/masuk')
  const links = page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]')
  await expect(links).toHaveCount(4)
  for (const link of await links.all()) {
    const response = await request.get((await link.getAttribute('href')) as string)
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toMatch(/^(image\/|application\/manifest\+json)/)
  }
})
