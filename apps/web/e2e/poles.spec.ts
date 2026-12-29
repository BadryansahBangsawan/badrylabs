/** Defects of the finished site that must not come back. */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { comesToRest, LAPTOP, open, PHONE } from './page'

/** Brings a scene into the window at the moment its ball rests, and waits for the ball. */
async function visit(page: Page, scene: string) {
  await page.evaluate((id) => {
    const section = document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
    window.scrollTo(0, section.offsetTop + (section.offsetHeight - innerHeight) * 0.7)
  }, scene)
  await comesToRest(page, scene)
}

for (const viewport of [PHONE, LAPTOP]) {
  test(`a hard flick to the end keeps the ball in the window at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await open(page)
    await visit(page, 'lain')
    const outside = await page.evaluate(async () => {
      const element = document.querySelector('#bola') as Element
      const end = document.documentElement.scrollHeight - innerHeight
      const from = scrollY
      const start = performance.now()
      let frames = 0
      for (let now = start; now - start < 1500; ) {
        now = await new Promise(requestAnimationFrame)
        // Seven screens a second, the speed of a hard flick on a phone.
        window.scrollTo(0, Math.min(from + ((now - start) / 1000) * 7 * innerHeight, end))
        const { top, bottom } = element.getBoundingClientRect()
        if (bottom < 0 || top > innerHeight) frames++
      }
      return frames
    })
    expect(outside).toBe(0)
  })
}

test('one loop moves the ball, however often its state changes', async ({ page }) => {
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window)
    const asked = new Map<FrameRequestCallback, number>()
    const seen = { most: 0 }
    Object.assign(window, { seen })
    window.requestAnimationFrame = (run) => {
      asked.set(run, (asked.get(run) ?? 0) + 1)
      seen.most = Math.max(seen.most, asked.get(run) ?? 0)
      return ask((now) => {
        asked.set(run, (asked.get(run) ?? 1) - 1)
        run(now)
      })
    }
  })
  await open(page)
  for (const scene of ['lain', 'garis', 'sakelar', 'tutup']) await visit(page, scene)
  expect(
    await page.evaluate(() => (window as unknown as { seen: { most: number } }).seen.most),
  ).toBe(1)
})

test('CatatBerkas shows its own logo in the bar and in its scene', async ({ page }) => {
  await open(page)
  for (const place of ['.bar a[href="#catatberkas"]', '.berkas [data-merek]']) {
    const logo = page.locator(`${place} svg.logo-produk`)
    await expect(logo.locator('path[fill="#0071E3"]'), place).toHaveCount(1)
    await expect(logo.locator('path[fill="#F5F5F7"]'), place).toHaveCount(1)
  }
  await expect(page.locator('.berkas .folder')).toHaveCount(0)
})
