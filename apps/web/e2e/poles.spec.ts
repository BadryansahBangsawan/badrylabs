/** Defects of the finished site that must not come back. */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { finger, mouse } from './hands'
import { ball, comesToRest, LAPTOP, open, PHONE } from './page'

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

for (const path of ['/', '/en']) {
  for (const viewport of [PHONE, { width: 768, height: 1024 }]) {
    test(`no title of ${path} lies on the brand in the bar at ${viewport.width}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      await open(page, { path })
      const found = await page.evaluate(async () => {
        const brand = document.querySelector('.bar-merek') as HTMLElement
        const logo = [...brand.children].map((part) => part.getBoundingClientRect())
        // Line by line, as the words are seen: a title is wider than its words, and a line is
        // higher than its letters.
        const lines = (scene: Element) =>
          [...scene.querySelectorAll('h1, h2, .merek, .nama')].flatMap((title) => {
            const range = document.createRange()
            range.selectNodeContents(title)
            return title.closest('.hanya-suara, [inert]')
              ? []
              : [...range.getClientRects()].map(({ left, right, top, bottom, height }) => ({
                  left,
                  right,
                  top: top + height * 0.12,
                  bottom: bottom - height * 0.12,
                }))
          })
        const seen = () => Number(getComputedStyle(brand).opacity)
        const touched = new Set<string>()
        const missing: string[] = []
        const overlaps: string[] = []
        for (const scene of document.querySelectorAll<HTMLElement>('[data-adegan]')) {
          const name = scene.dataset.adegan ?? ''
          const end = scene.offsetTop + scene.offsetHeight - innerHeight
          for (let y = end; y <= end + innerHeight; y += 11) {
            window.scrollTo(0, y)
            await new Promise(requestAnimationFrame)
            if (y === end && seen() < 1) missing.push(name)
            const words = lines(scene)
            if (words.every(({ bottom }) => bottom < 0)) break
            const hit = words.some((line) =>
              logo.some(
                (part) =>
                  line.left < part.right &&
                  line.right > part.left &&
                  line.top < part.bottom &&
                  line.bottom > part.top,
              ),
            )
            if (hit) touched.add(name)
            if (hit && seen() > 0.02) overlaps.push(`${name} at ${y - end}`)
          }
        }
        return { touched: touched.size, missing, overlaps }
      })
      expect(found.touched).toBeGreaterThan(5)
      expect(found.missing).toEqual([])
      expect(found.overlaps).toEqual([])
    })
  }
}

test.describe('on a phone', () => {
  test.use({ viewport: PHONE, hasTouch: true })

  test('the ball is white where it crosses the ember button, under its words', async ({ page }) => {
    await open(page)
    await visit(page, 'sakelar')
    const crossing = await page.evaluate(async () => {
      const ball = document.querySelector('#bola') as HTMLElement
      const body = ball.querySelector('.bola-badan') as HTMLElement
      const button = document.querySelector('.kontak .tombol-ember') as HTMLElement
      const words = button.querySelector('span') as HTMLElement
      const ember = getComputedStyle(button).backgroundColor
      const from = scrollY
      const to = document.documentElement.scrollHeight - innerHeight
      const start = performance.now()
      const seen = { inside: 0, ember: 0, overWords: 0, hidden: 0 }
      for (let part = 0; part < 1; ) {
        const now = await new Promise(requestAnimationFrame)
        part = Math.min(Math.max((now - start) / 1600, 0), 1)
        const [b, k, w] = [ball, button, words].map((one) => one.getBoundingClientRect()) as [
          DOMRect,
          DOMRect,
          DOMRect,
        ]
        const middle = b.top + b.height / 2
        if (middle > k.top && middle < k.bottom) {
          seen.inside++
          const poured = Number(ball.style.getPropertyValue('--isi'))
          if (getComputedStyle(body).backgroundColor === ember && poured < 0.4) seen.ember++
        }
        if (b.right > w.left && b.left < w.right && b.bottom > w.top && b.top < w.bottom) {
          seen.overWords++
          const copy = document.querySelector('.tulisan-tombol .tombol-ember span')
          const same = copy?.getBoundingClientRect()
          const above =
            copy && getComputedStyle(copy).visibility === 'visible' && same?.left === w.left
          if (!above || same?.top !== w.top) seen.hidden++
        }
        // Last: the ball follows the page in the next frame.
        window.scrollTo(0, from + (to - from) * part)
      }
      return seen
    })
    expect(crossing.inside).toBeGreaterThan(0)
    expect(crossing.ember).toBe(0)
    expect(crossing.hidden).toBe(0)
    await comesToRest(page, 'tutup')
    const color = page.locator('#bola .bola-badan')
    await expect(color).toHaveCSS('background-color', 'rgb(255, 90, 31)')
  })
})

for (const [name, viewport, hand] of [
  ['mouse, 1440', LAPTOP, mouse],
  ['finger, 390', PHONE, finger],
] as const) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: hand === finger })

    test('garis: the slider says the day under the hand, and today after it', async ({ page }) => {
      await open(page)
      await visit(page, 'garis')
      const slider = page.locator('#bola[role="slider"]')
      const label = page.locator('.garis [data-baca]')
      const today = (await slider.getAttribute('aria-valuetext')) ?? ''
      const last = (await slider.getAttribute('aria-valuenow')) ?? ''
      const from = await ball(page)
      const by = await hand(page)
      await by.down(from)
      for (const part of [0.7, 0.4]) {
        for (let i = 0; i < 10; i++) {
          await by.move({
            x: from.x + (viewport.width * part - from.x) * ((i + 1) / 10),
            y: from.y,
          })
          await page.waitForTimeout(12)
        }
        await expect.poll(async () => (await ball(page)).x).toBeLessThan(viewport.width * part + 3)
        const day = (await label.textContent()) ?? ''
        expect(day).not.toBe(today)
        await expect(slider).toHaveAttribute('aria-valuetext', day)
        expect(Number(await slider.getAttribute('aria-valuenow'))).toBeLessThan(Number(last))
      }
      await by.up()
      await comesToRest(page, 'garis')
      await expect(slider).toHaveAttribute('aria-valuetext', today)
      await expect(slider).toHaveAttribute('aria-valuenow', last)
    })
  })
}
