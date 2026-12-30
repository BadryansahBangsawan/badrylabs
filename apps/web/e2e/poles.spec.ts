/** Defects of the finished site that must not come back. */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { finger, mouse } from './hands'
import { ball, comesToRest, LAPTOP, open, PHONE, scrollTo } from './page'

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

  test(`a line that leaves at the top does not take the ball along at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await open(page)
    await page.evaluate(() => {
      const scene = document.querySelector('[data-adegan="garis"]') as HTMLElement
      window.scrollTo(0, scene.offsetTop + innerHeight * 0.6)
    })
    // It lies on the line, half way, once it has stood still for a while.
    let before = { x: 0, y: 0 }
    let still = 0
    await expect
      .poll(
        async () => {
          const now = await ball(page)
          still = Math.hypot(now.x - before.x, now.y - before.y) < 0.1 ? still + 1 : 0
          before = now
          return still
        },
        { intervals: [150] },
      )
      .toBeGreaterThan(3)
    // The page is suddenly further: the end of the line lies above the window, the ball is still on
    // its way there and the next scene has not come up.
    const hidden = await page.evaluate(async () => {
      const element = document.querySelector('#bola') as Element
      const scene = document.querySelector('[data-adegan="garis"]') as HTMLElement
      window.scrollTo(0, scene.offsetTop + innerHeight * 1.8)
      let part = 0
      const start = performance.now()
      for (let now = start; now - start < 1200; ) {
        now = await new Promise(requestAnimationFrame)
        const { top, height } = element.getBoundingClientRect()
        part = Math.max(part, -top / height)
      }
      return part
    })
    // Pressed flat or stretched it may cross the edge a little.
    expect(hidden).toBeLessThan(0.33)
  })
}

test('one loop moves the ball, however often its state changes', async ({ page }) => {
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window)
    const asked = new Map<FrameRequestCallback, number>()
    const seen = { most: 0 }
    Object.assign(window, { seen })
    window.requestAnimationFrame = (run) => {
      // GSAP restarts its own ticker this way; its callback is a plain function, ours are arrows.
      if (String(run).startsWith('function')) return ask(run)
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
          // White from edge to edge of the button, ember outside it.
          const { backgroundImage } = getComputedStyle(body)
          const stops = [...backgroundImage.matchAll(/([\d.]+)%/g)].map(([, part]) => Number(part))
          const top = b.top + ((stops[0] ?? 100) / 100) * b.height
          const foot = b.top + ((stops[2] ?? 0) / 100) * b.height
          const white = backgroundImage.includes('rgb(255, 255, 255)')
          const off = Math.max(
            Math.abs(top - Math.max(k.top, b.top)),
            Math.abs(foot - Math.min(k.bottom, b.bottom)),
          )
          if (!white || off > 3) seen.ember++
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

test.describe('sound', () => {
  /** Writes down every sample that starts, how many play at once, and the state of the audio. */
  const listen = (page: Page) =>
    page.addInitScript(() => {
      const heard = { started: 0, now: 0, most: 0, contexts: [] as AudioContext[] }
      Object.assign(window, { heard })
      const { start } = AudioBufferSourceNode.prototype
      AudioBufferSourceNode.prototype.start = function (...when) {
        heard.started++
        heard.now++
        heard.most = Math.max(heard.most, heard.now)
        this.addEventListener('ended', () => heard.now--)
        start.apply(this, when)
      }
      window.AudioContext = class extends AudioContext {
        constructor() {
          super()
          heard.contexts.push(this)
        }
      }
    })
  const heard = (page: Page) =>
    page.evaluate(() => {
      const { started, most, contexts } = (
        window as unknown as {
          heard: { started: number; most: number; contexts: AudioContext[] }
        }
      ).heard
      return { started, most, states: contexts.map(({ state }) => state) }
    })
  const samples = (page: Page) => {
    const names = new Set<string>()
    page.on('request', (request) => {
      const { pathname } = new URL(request.url())
      if (/\.wav$|\/suara-?[^/]*\.js$/.test(pathname)) names.add(pathname)
    })
    return names
  }

  test('is off at first: nothing is loaded and nothing plays, also after a tap', async ({
    page,
  }) => {
    await listen(page)
    const loaded = samples(page)
    await open(page)
    await visit(page, 'lain')
    await page.locator('#bola').click()
    await page.waitForTimeout(600)
    await visit(page, 'tutup')
    await expect(page.locator('[data-suara]')).toHaveAttribute('aria-pressed', 'false')
    expect([...loaded]).toEqual([])
    expect(await heard(page)).toEqual({ started: 0, most: 0, states: [] })
  })

  const viewportMiddle = { x: 700, y: 330 }

  test('turned on it plays, is remembered in both languages and waits for a tap', async ({
    page,
  }) => {
    await listen(page)
    const loaded = samples(page)
    await open(page)
    await visit(page, 'tutup')
    const button = page.locator('[data-suara]')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await heard(page)).started).toBeGreaterThan(0)
    const wavs = [...loaded].filter((name) => name.endsWith('.wav'))
    expect(wavs).toHaveLength(6)
    const bodies = await Promise.all(
      wavs.map(async (name) => (await page.request.get(name)).body()),
    )
    expect(bodies.reduce((sum, { length }) => sum + length, 0)).toBeLessThan(60 * 1024)

    await page.goto('/en')
    await page.waitForFunction(() => document.documentElement.classList.contains('hidup'))
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    for (const scene of ['lain', 'sakelar', 'tutup']) await visit(page, scene)
    expect(await heard(page)).toEqual({ started: 0, most: 0, states: [] })

    // The first tap wakes the sound; what the ball does after it is heard.
    await page.mouse.click(viewportMiddle.x, viewportMiddle.y)
    await expect
      .poll(async () => {
        await page.locator('#bola').dispatchEvent('click')
        return (await heard(page)).started
      })
      .toBeGreaterThan(0)

    await button.click()
    await page.goto('/')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
  })

  test('never has more than four voices, and none in a hidden tab', async ({ page }) => {
    await listen(page)
    await open(page)
    await visit(page, 'tutup')
    await page.locator('[data-suara]').click()
    await expect.poll(async () => (await heard(page)).started).toBeGreaterThan(0)
    await page.evaluate(async () => {
      const element = document.querySelector('#bola') as HTMLElement
      for (let i = 0; i < 40; i++) {
        element.click()
        await new Promise((resolve) => setTimeout(resolve, 25))
      }
    })
    const busy = await heard(page)
    expect(busy.started).toBeGreaterThan(5)
    expect(busy.most).toBeLessThanOrEqual(4)

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expect.poll(async () => (await heard(page)).states).toEqual(['suspended'])
    const before = (await heard(page)).started
    await page.evaluate(() => (document.querySelector('#bola') as HTMLElement).click())
    await page.waitForTimeout(500)
    expect((await heard(page)).started).toBe(before)
  })
})

test('rows of the other projects do not snap when the ball lands right after a jump', async ({
  page,
}) => {
  await page.setViewportSize(PHONE)
  await page.addInitScript(() => {
    const shift = { sum: 0 }
    Object.assign(window, { shift })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        shift.sum += (entry as PerformanceEntry & { value: number }).value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await open(page)
  await scrollTo(page, 40)
  await comesToRest(page, 'tutup')
  await visit(page, 'saldo')
  await visit(page, 'lain')
  await page.waitForTimeout(900)
  const sum = await page.evaluate(() => (window as unknown as { shift: { sum: number } }).shift.sum)
  expect(sum).toBeLessThan(0.02)
})
