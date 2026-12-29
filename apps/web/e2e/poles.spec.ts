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
