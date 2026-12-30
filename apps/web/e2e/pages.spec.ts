import AxeBuilder from '@axe-core/playwright'
import { firstSite } from '@badrylabs/contract'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { ball, comesToRest, LAPTOP, open, PHONE, scrollTo } from './page'

test.describe.configure({ mode: 'parallel' })

/** The base of the product pages. What one page does is tested in a file of its own. */
const PRODUCTS = [
  ['catatkerja', 'CatatKerja'],
  ['catatsaldo', 'CatatSaldo'],
  ['catatberkas', 'CatatBerkas'],
  ['pairdraw', 'Pairdraw'],
  ['awet', 'Awet'],
] as const

const first = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLElement>('#layar-pertama')?.dataset.adegan ?? '')

for (const [i, [slug, name]] of PRODUCTS.entries()) {
  const app = firstSite.apps[i]

  test(`/${slug}: head, bar, the words of the owner and the way on`, async ({ page }) => {
    for (const lang of ['id', 'en'] as const) {
      const path = lang === 'id' ? `/${slug}` : `/en/${slug}`
      await open(page, { path })
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      await expect(page).toHaveTitle(new RegExp(`^${name}: `))
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        'href',
        new RegExp(`${path}$`),
      )
      await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
        'href',
        new RegExp(`/en/${slug}$`),
      )
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        new RegExp(`/og/${slug}-${lang}.png$`),
      )
      const data = await page.locator('script[type="application/ld+json"]').textContent()
      expect(JSON.parse(data ?? '')['@graph'][1]).toMatchObject({
        '@type': 'SoftwareApplication',
        name,
      })

      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
      await expect(page.locator('.bar [aria-current="page"]')).toHaveAttribute('aria-label', name)
      await expect(
        page
          .locator('main')
          .getByText(app?.button[lang] ?? '')
          .first(),
      ).toBeVisible()
      const next = PRODUCTS[(i + 1) % PRODUCTS.length]
      await expect(page.locator('.lanjut')).toHaveAttribute(
        'href',
        lang === 'id' ? `/${next?.[0]}` : `/en/${next?.[0]}`,
      )
      await expect(page.locator('.lanjut')).toContainText(next?.[1] ?? '')
      await comesToRest(page, await first(page))
    }
  })

  test(`/${slug}: only its own files, no sideways scroll, targets of 44 px`, async ({ page }) => {
    const files: string[] = []
    page.on('request', (request) => files.push(new URL(request.url()).pathname))
    await open(page, { path: `/${slug}` })
    for (const [other] of PRODUCTS) {
      const css = files.filter((file) => new RegExp(`/${other}-[^/]+\\.css$`).test(file))
      expect(css, other).toHaveLength(other === slug ? 1 : 0)
    }
    expect(files.filter((file) => /\/motion-/.test(file))).toEqual([])

    for (const width of [320, 390, 768, 1440, 1920]) {
      await page.setViewportSize({ width, height: width < 700 ? 720 : 1000 })
      // The ball takes its new size in the frame that draws the new window; look after that one.
      await page.evaluate(
        () => new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn))),
      )
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBe(
        width,
      )
      const small = await page.evaluate(() =>
        [...document.querySelectorAll('a, button, input')]
          .filter((element) => {
            const { width: w, height: h } = element.getBoundingClientRect()
            return w > 0 && (w < 43.5 || h < 43.5)
          })
          .map((element) => element.outerHTML.slice(0, 90)),
      )
      expect(small, `${width}`).toEqual([])
    }
  })

  for (const viewport of [PHONE, LAPTOP]) {
    test(`/${slug}: axe finds nothing serious at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      for (const path of [`/${slug}`, `/en/${slug}`]) {
        await open(page, { path })
        const screens = await page.evaluate(() => document.body.scrollHeight / innerHeight)
        for (let at = 0; at < screens; at += 0.9) {
          await scrollTo(page, at)
          await page.waitForTimeout(700)
          const { violations } = await new AxeBuilder({ page }).analyze()
          const serious = violations.filter(
            ({ impact }) => impact === 'serious' || impact === 'critical',
          )
          expect(serious.map(({ id, nodes }) => [at, id, nodes[0]?.html])).toEqual([])
        }
      }
    })
  }

  test(`/${slug}: stands without script and without motion`, async ({ browser }) => {
    for (const options of [{ javaScriptEnabled: false }, { reducedMotion: 'reduce' as const }]) {
      const page = await browser.newPage({ ...options, viewport: PHONE })
      await page.goto(`/${slug}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.locator('#bola')).toBeHidden()
      for (const station of await page.locator('[data-stasiun]').all()) {
        await expect(station).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      }
      await expect(page.locator('.lanjut')).toBeVisible()
      await page.close()
    }
  })
}

/** Records the page changes: which names travel, and where from and to. */
const watchChanges = (page: Page) =>
  page.addInitScript(() => {
    addEventListener('pagereveal', async (event) => {
      const change = (event as PageRevealEvent).viewTransition
      const store = (value: unknown) => sessionStorage.setItem('ganti', JSON.stringify(value))
      if (!change) return store(null)
      await change.ready
      const names = document
        .getAnimations()
        .map(({ effect }) => (effect as KeyframeEffect).pseudoElement ?? '')
        .filter((name) => name.includes('group'))
      // The engine of this page starts meanwhile; the ball that travels must stay the same one.
      const carrier = () =>
        [...document.querySelectorAll('#bola, [data-stasiun]')].find(
          (element) => getComputedStyle(element).viewTransitionName === 'bola',
        )
      const first = carrier()
      let same = first !== undefined
      let running = true
      change.finished.finally(() => {
        running = false
      })
      while (running) {
        same &&= carrier() === first
        await new Promise(requestAnimationFrame)
      }
      store([...new Set(names), same ? 'one ball' : 'another ball'])
    })
  })

const changed = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem('ganti') ?? 'null') as string[] | null)

for (const viewport of [PHONE, LAPTOP]) {
  for (const [slug, name] of PRODUCTS) {
    test(`home to ${slug} and back, on one object, at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await watchChanges(page)
      await open(page)
      await page.locator(`#${slug}`).evaluate((section) => {
        const { offsetTop, offsetHeight } = section as HTMLElement
        window.scrollTo(0, offsetTop + (offsetHeight - innerHeight) * 0.7)
      })
      const scene = await page
        .locator(`#${slug}`)
        .evaluate((section) => (section as HTMLElement).dataset.adegan ?? '')
      await comesToRest(page, scene)
      const before = { scroll: await page.evaluate(() => scrollY), ball: await ball(page) }

      await page.getByRole('link', { name: `${name}, lihat halamannya` }).click()
      await expect(page).toHaveURL(new RegExp(`/${slug}$`))
      await expect.poll(() => changed(page)).toContain('::view-transition-group(benda)')
      expect(await changed(page)).toContain('::view-transition-group(bola)')
      expect(await changed(page)).toContain('one ball')
      await comesToRest(page, await first(page))
      await expect(page.locator('html')).not.toHaveClass(/jembatan|ke-/)

      await page.goBack()
      await expect(page).toHaveURL(/:\d+\/$/)
      await expect.poll(() => changed(page)).toContain('::view-transition-group(benda)')
      expect(await changed(page)).toContain('one ball')
      await comesToRest(page, scene)
      expect(await page.evaluate(() => scrollY)).toBeCloseTo(before.scroll, 0)
      const after = await ball(page)
      expect(Math.hypot(after.x - before.ball.x, after.y - before.ball.y)).toBeLessThan(3)
    })
  }
}

test('reduced motion: the page changes with a plain cut', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: LAPTOP })
  await watchChanges(page)
  await page.goto('/#catatkerja')
  await page.getByRole('link', { name: 'CatatKerja, lihat halamannya' }).click()
  await expect(page).toHaveURL(/\/catatkerja$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await changed(page)).toBeNull()
  await page.close()
})

test('the sitemap lists the five pages in both languages', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text()
  for (const [slug] of PRODUCTS) {
    expect(xml).toMatch(new RegExp(`<loc>[^<]+/${slug}</loc>`))
    expect(xml).toMatch(new RegExp(`<loc>[^<]+/en/${slug}</loc>`))
  }
})
