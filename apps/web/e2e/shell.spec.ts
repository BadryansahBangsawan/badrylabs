import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'
import { AT_CHECK, ball, card, comesToRest, LAPTOP, open, PHONE, scrollTo } from './page'

test.describe('the opening', () => {
  test('starts with the whole B and ends with the ball under the headline', async ({ page }) => {
    await open(page, { opening: true })
    const [start, hole] = await page.evaluate(() =>
      ['#bola', '[data-lubang]'].map((query) => {
        const box = (document.querySelector(query) as Element).getBoundingClientRect()
        return [box.x + box.width / 2, box.y + box.height / 2]
      }),
    )
    expect(
      Math.hypot((start?.[0] ?? 0) - (hole?.[0] ?? 0), (start?.[1] ?? 0) - (hole?.[1] ?? 0)),
    ).toBeLessThan(20)
    await comesToRest(page, 'beranda')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('.bar')).toHaveCSS('opacity', '1')
  })

  test('plays once per visit', async ({ page }) => {
    await open(page, { opening: true })
    await comesToRest(page, 'beranda')
    await page.reload()
    await expect(page.locator('html')).not.toHaveClass(/buka/)
    await comesToRest(page, 'beranda')
  })

  for (const [name, skip] of [
    ['a scroll', 'wheel'],
    ['a tap', 'click'],
    ['a key', 'key'],
  ] as const) {
    test(`${name} skips it`, async ({ page }) => {
      await open(page, { opening: true })
      if (skip === 'wheel') await page.mouse.wheel(0, 40)
      else if (skip === 'click') await page.mouse.click(200, 850)
      else await page.keyboard.press('ArrowUp')
      await expect(page.locator('.bar')).toHaveCSS('opacity', '1', { timeout: 300 })
      await expect(page.locator('.b-besar')).toHaveCSS('transform', 'none', { timeout: 300 })
    })
  }
})

test('sends one small script, the motion code after the first paint, and no React', async ({
  page,
}) => {
  const scripts: string[] = []
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname)
  })
  await open(page)
  const html = await (await page.request.get('/', { headers: { accept: 'text/html' } })).text()
  // The description for search engines is data, not code.
  expect(html.match(/<script(?! type="application\/ld\+json")/g)).toHaveLength(2)
  expect(html).not.toContain('$_TSR')
  const { painted, first } = await page.evaluate((motion) => {
    const entry = performance.getEntriesByType('resource').find(({ name }) => name.endsWith(motion))
    return {
      painted: performance.getEntriesByName('first-paint')[0]?.startTime ?? 0,
      first: entry?.startTime ?? 0,
    }
  }, scripts[1] ?? '')
  expect(first).toBeGreaterThanOrEqual(painted)
})

test('asks for no frames when nothing moves', async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window)
    const counter = window as unknown as { frames: number }
    counter.frames = 0
    window.requestAnimationFrame = (callback) => {
      counter.frames++
      return original(callback)
    }
  })
  const frames = () => page.evaluate(() => (window as unknown as { frames: number }).frames)
  await open(page)
  for (const at of [0, AT_CHECK]) {
    await scrollTo(page, at)
    await page.waitForTimeout(3500)
    const before = await frames()
    await page.waitForTimeout(1000)
    expect((await frames()) - before).toBe(0)
  }
})

test('nothing shifts, from the opening to the last scene', async ({ page }) => {
  // Kept with what moved, so that a failure names it.
  await page.addInitScript(() => {
    const shifts: string[] = []
    Object.assign(window, { shifts })
    type Shift = PerformanceEntry & {
      value: number
      sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[]
    }
    new PerformanceObserver((list) => {
      for (const { startTime, value, sources } of list.getEntries() as Shift[])
        shifts.push(
          `${value} at ${Math.round(startTime)} ms, scrolled ${Math.round(scrollY)}: ${sources
            .map(({ node, previousRect, currentRect }) => {
              const { className, nodeName } = (node ?? {}) as Element
              return `${nodeName} ${className} ${JSON.stringify([previousRect, currentRect])}`
            })
            .join('; ')}`,
        )
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await open(page, { opening: true })
  await comesToRest(page, 'beranda')
  await scrollTo(page, Number.POSITIVE_INFINITY)
  await expect(page.locator('footer, [data-adegan]').last()).toBeInViewport()
  expect(await page.evaluate(() => (window as unknown as { shifts: string[] }).shifts)).toEqual([])
})

test.describe('without motion', () => {
  test('reduced motion: every scene shows its result, nothing is loaded for movement', async ({
    browser,
  }) => {
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: LAPTOP })
    const scripts: string[] = []
    page.on('request', (request) => {
      if (request.resourceType() === 'script') scripts.push(request.url())
    })
    await page.goto('/')
    await page.waitForTimeout(500)
    expect(scripts).toHaveLength(1)
    await expect(page.locator('#bola')).toBeHidden()
    const stations = page.locator('[data-stasiun]')
    expect(await stations.count()).toBe(10)
    for (const station of await stations.all()) {
      await expect(station).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    }
    await page.locator('.bar nav a[href="#catatkerja"]').click()
    await expect(page.locator('.kartu-hadir')).toBeInViewport()
    await expect(page.locator('.bar')).toHaveAttribute('data-bar', 'kerja')
    await page.close()
  })

  test('no script: every word, picture and link is there', async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: PHONE })
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Satu orang,lima aplikasi')
    await expect(page.getByRole('link', { name: 'catatkerja.com' })).toHaveAttribute(
      'href',
      'https://catatkerja.com',
    )
    await expect(page.getByRole('link', { name: 'Ngobrol' }).first()).toBeVisible()
    await expect(page.locator('.kartu-hadir')).toContainText('Hadir')
    await page.close()
  })
})

for (const viewport of [PHONE, LAPTOP]) {
  test(`axe finds nothing serious at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await open(page)
    for (const at of [0, AT_CHECK]) {
      await scrollTo(page, at)
      await page.waitForTimeout(900)
      const { violations } = await new AxeBuilder({ page }).analyze()
      const serious = violations.filter(
        ({ impact }) => impact === 'serious' || impact === 'critical',
      )
      expect(serious.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([])
    }
  })
}

for (const width of [390, 768, 1440, 1920]) {
  test(`fits ${width} without scrolling sideways`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 })
    await open(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await scrollTo(page, AT_CHECK)
    await expect(card(page)).toContainText('Hadir')
    expect((await ball(page)).r).toBeGreaterThan(40)
  })
}
