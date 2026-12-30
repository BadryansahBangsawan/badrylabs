import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const pages = [
  { path: '/privasi', lang: 'id', heading: 'Privasi', other: 'EN, English', to: '/en/privacy' },
  {
    path: '/en/privacy',
    lang: 'en',
    heading: 'Privacy',
    other: 'ID, Bahasa Indonesia',
    to: '/privasi',
  },
] as const

for (const { path, lang, heading, other, to } of pages) {
  for (const width of [390, 768, 1440]) {
    test(`${path} reads well at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      const response = await page.goto(path)
      expect(response?.status()).toBe(200)
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }

  test(`${path} tells search engines about both languages`, async ({ page, baseURL }) => {
    await page.goto(path)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${baseURL}${path}`)
    for (const [hreflang, href] of [
      ['id', '/privasi'],
      ['en', '/en/privacy'],
    ]) {
      await expect(page.locator(`head link[hreflang="${hreflang}"]`)).toHaveAttribute(
        'href',
        `${baseURL}${href}`,
      )
    }
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      lang === 'id'
        ? 'Apa yang disimpan situs ini, dan cara minta dihapus.'
        : 'What this site stores, and how to have it removed.',
    )
  })

  test(`${path} loads the shared script and nothing from elsewhere`, async ({ page, baseURL }) => {
    const asked: string[] = []
    const scripts: string[] = []
    page.on('request', (request) => {
      asked.push(new URL(request.url()).origin)
      if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname)
    })
    await page.goto('/ngobrol', { waitUntil: 'networkidle' })
    const shared = scripts.splice(0)
    await page.goto(path, { waitUntil: 'networkidle' })
    expect(scripts.filter((script) => !shared.includes(script))).toEqual([])
    expect([...new Set(asked)]).toEqual([baseURL])
  })

  test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false })

    test(`${path} switches language and names the contacts`, async ({ page }) => {
      await page.goto(path)
      await expect(page.getByRole('link', { name: 'DM @badry.labs' })).toHaveAttribute(
        'href',
        'https://ig.me/m/badry.labs',
      )
      await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
        'href',
        'https://wa.me/6285244304050',
      )
      await page.getByRole('link', { name: other }).click()
      await expect(page).toHaveURL(to)
    })
  })
}

test('the form links to the page in its own language and keeps the draft', async ({ page }) => {
  await page.goto('/ngobrol', { waitUntil: 'networkidle' })
  await page.getByLabel('Nama').fill('Rina')
  await page.getByRole('link', { name: 'Privasi' }).click()
  await expect(page).toHaveURL('/privasi')
  await page.goBack({ waitUntil: 'networkidle' })
  await expect(page.getByLabel('Nama')).toHaveValue('Rina')
  await page.goto('/en/ngobrol')
  await page.getByRole('link', { name: 'Privacy' }).click()
  await expect(page).toHaveURL('/en/privacy')
})

test('the bar scrolls away with the page and leaves the text free', async ({ page }) => {
  await page.goto('/privasi')
  await page.evaluate(() => window.scrollTo(0, 600))
  await expect(page.getByRole('navigation', { name: 'Bahasa' })).not.toBeInViewport()
})
