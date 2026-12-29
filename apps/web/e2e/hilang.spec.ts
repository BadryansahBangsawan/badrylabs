import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

for (const [path, heading, back, home] of [
  ['/tidak-ada', 'Halamannya nggak ada', 'Ke beranda', '/'],
  ['/en/not-here/at-all', 'Nothing lives here', 'Go home', '/en'],
] as const) {
  for (const width of [390, 1440]) {
    test(`${path} is a real 404 with a way home at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      const response = await page.goto(path)
      expect(response?.status()).toBe(404)
      await expect(page.getByRole('heading', { name: heading })).toBeVisible()
      await expect(page.getByRole('link', { name: back })).toHaveAttribute('href', home)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }
}

test('the sent page leads to the form when nothing was sent', async ({ page }) => {
  await page.goto('/terkirim')
  await expect(page).toHaveURL('/ngobrol')
})
