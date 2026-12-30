/** What each section of /pairdraw does, by hand and by keyboard. */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { finger, mouse } from './hands'
import { away, ball, comesToRest, LAPTOP, open, PHONE } from './page'

type Scene = 'mula' | 'berkas' | 'agen' | 'akhir'

const section = (page: Page, scene: Scene) => page.locator(`[data-adegan="pairdraw-${scene}"]`)
const news = (page: Page, scene: Scene) => section(page, scene).locator('[data-kabar]')
const control = (page: Page) => page.locator('#bola')

/** Scrolls as a hand does until the scene fills the window, and waits for the ball. */
async function visit(page: Page, scene: Scene) {
  await page.evaluate(async (id) => {
    const element = document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
    const last = document.documentElement.scrollHeight - innerHeight
    // The end of the curve is at the end of the page, below the first window of its section.
    const goal = id.endsWith('akhir') ? last : Math.min(Math.max(element.offsetTop - 20, 0), last)
    while (Math.abs(goal - scrollY) > 1) {
      window.scrollTo(0, Math.min(scrollY + 90, goal))
      await new Promise(requestAnimationFrame)
    }
  }, `pairdraw-${scene}`)
  await comesToRest(page, `pairdraw-${scene}`)
  await expect(control(page)).toHaveAttribute('data-di', `pairdraw-${scene}`)
}

/** The path of the curve the window shows. */
const curve = (page: Page) =>
  section(page, 'akhir')
    .locator('[data-bidang]:visible path')
    .first()
    .evaluate((path) => path.getAttribute('d'))

/** The same when it has stopped swinging. */
async function restingCurve(page: Page) {
  let last: string | null = null
  await expect
    .poll(
      async () => {
        const before = last
        last = await curve(page)
        return last === before
      },
      { intervals: [200] },
    )
    .toBe(true)
  return last
}

const drawn = (page: Page, stage: string) =>
  section(page, 'agen').locator(`[data-tahap="${stage}"] [data-bagian]`)

for (const [name, viewport, take] of [
  ['finger', PHONE, finger],
  ['mouse', LAPTOP, mouse],
] as const) {
  test.describe(`by ${name}`, () => {
    test.use({ viewport })

    /** Presses the ball, or anything at a place, for a moment. */
    async function tap(page: Page, at?: { x: number; y: number }) {
      const hand = await take(page)
      await hand.down(at ?? (await ball(page)))
      await hand.up()
    }

    /** Takes the ball along and holds it there. */
    async function pull(page: Page, by: { x: number; y: number }) {
      const hand = await take(page)
      const from = await ball(page)
      await hand.down(from)
      // A finger that rests on the ball for a moment has it; one that moves on scrolls the page.
      await page.waitForTimeout(260)
      for (let i = 1; i <= 10; i++) {
        await hand.move({ x: from.x + (by.x * i) / 10, y: from.y + (by.y * i) / 10 })
      }
      return hand
    }

    test('the ball draws a frame and the agent fills it', async ({ page }) => {
      await open(page, { path: '/pairdraw' })
      await comesToRest(page, 'pairdraw-mula')
      const frame = section(page, 'mula').locator('[data-bingkai]')
      const hand = await pull(page, { x: -90, y: -80 })
      await expect(frame).toBeVisible()
      await expect(frame.locator('[data-ukuran]')).toHaveText(/^\d+ × \d+$/)
      await hand.up()
      await expect(news(page, 'mula')).toHaveText(/^Agen selesai ngisi bingkai, \d+ × \d+$/)
      await comesToRest(page, 'pairdraw-mula')
    })

    test('the ball is the dot of .fig, is knocked off and comes back', async ({ page }) => {
      await open(page, { path: '/pairdraw' })
      await visit(page, 'berkas')
      await tap(page)
      await expect.poll(() => away(page, 'pairdraw-berkas')).toBeGreaterThan(60)
      await comesToRest(page, 'pairdraw-berkas')

      const box = await page.locator('[data-format="svg"]').boundingBox()
      await tap(page, { x: (box?.x ?? 0) + 20, y: (box?.y ?? 0) + 20 })
      await expect(section(page, 'berkas').locator('[data-huruf]')).toHaveText('svg')
      await expect(news(page, 'berkas')).toHaveText('.svg, diekspor')
      await expect(control(page)).toHaveAttribute('aria-valuetext', '.svg, diekspor')
      await comesToRest(page, 'pairdraw-berkas')
    })

    test('the ball sends the line and the agents draw it in three stages', async ({ page }) => {
      await open(page, { path: '/pairdraw' })
      await visit(page, 'agen')
      await expect(news(page, 'agen')).toHaveText('Selesai digambar: bikin layar masuk')
      const before = await drawn(page, 'jadi').count()
      await page.getByRole('textbox', { name: 'Tulis yang mau digambar' }).fill('bikin layar zakat')
      await comesToRest(page, 'pairdraw-agen')
      await tap(page)
      await expect(news(page, 'agen')).toHaveText('Agen lagi gambar')
      await expect(news(page, 'agen')).toHaveText('Selesai digambar: bikin layar zakat')
      for (const stage of ['sketsa', 'abu', 'jadi']) {
        expect(await drawn(page, stage).count()).toBeGreaterThan(1)
      }
      expect(before).toBeGreaterThan(1)
      await comesToRest(page, 'pairdraw-agen')
    })

    test('the ball bends the curve while it is pulled and springs back', async ({ page }) => {
      await open(page, { path: '/pairdraw' })
      await visit(page, 'akhir')
      await expect(section(page, 'akhir')).not.toHaveAttribute('data-tarik')
      const rest = await restingCurve(page)
      const hand = await pull(page, { x: -110, y: -60 })
      await expect(section(page, 'akhir')).toHaveAttribute('data-tarik')
      expect(await curve(page)).not.toBe(rest)
      await expect(section(page, 'akhir').locator('[data-xy]')).toHaveText(/^-?\d+, -?\d+$/)
      await hand.up()
      await comesToRest(page, 'pairdraw-akhir')
      await expect.poll(() => curve(page)).toBe(rest)
    })
  })
}

test('every section answers the keyboard, with a name and a value', async ({ page }) => {
  await open(page, { path: '/pairdraw' })
  const it = control(page)

  await comesToRest(page, 'pairdraw-mula')
  await it.focus()
  await expect(it).toHaveRole('slider')
  await expect(it).toHaveAccessibleName('Tarik bingkai, agen yang ngisi')
  await expect(it).toHaveAttribute('aria-valuetext', 'belum ada bingkai')
  await page.keyboard.press('End')
  await expect(it).toHaveAttribute('aria-valuetext', /^bingkai \d+ × \d+$/)
  await expect(news(page, 'mula')).toHaveText(/^Agen selesai ngisi bingkai, \d+ × \d+$/)
  await page.keyboard.press('Home')
  await expect(it).toHaveAttribute('aria-valuetext', 'belum ada bingkai')

  await visit(page, 'berkas')
  await expect(it).toHaveAccessibleName('Format berkas')
  await expect(it).toHaveAttribute('aria-valuetext', '.fig, dibuka dan disimpan balik')
  await page.keyboard.press('ArrowRight')
  await expect(it).toHaveAttribute('aria-valuetext', '.png, diekspor')
  await expect(page.locator('[data-format="png"]')).toHaveAttribute('aria-pressed', 'true')

  await visit(page, 'agen')
  await expect(it).toHaveRole('button')
  await expect(it).toHaveAccessibleName('Kirim: bikin layar masuk')
  await expect(news(page, 'agen')).toHaveText('Selesai digambar: bikin layar masuk')
  await it.press('Enter')
  await expect(news(page, 'agen')).toHaveText('Agen lagi gambar')
  const line = page.getByRole('textbox', { name: 'Tulis yang mau digambar' })
  await line.fill('bikin layar resep')
  await line.press('Enter')
  await expect(news(page, 'agen')).toHaveText('Selesai digambar: bikin layar resep')
  await expect(it).toHaveAccessibleName('Kirim: bikin layar resep')

  await visit(page, 'akhir')
  await it.focus()
  await expect(it).toHaveAccessibleName('Tarik ujung kurva')
  const [rest, value] = [await restingCurve(page), await it.getAttribute('aria-valuetext')]
  expect(value).toMatch(/^x -?\d+, y -?\d+$/)
  await page.keyboard.press('End')
  await expect(it).not.toHaveAttribute('aria-valuetext', value ?? '')
  await expect.poll(() => curve(page)).not.toBe(rest)
  await page.keyboard.press('Home')
  await comesToRest(page, 'pairdraw-akhir')
  await expect.poll(() => curve(page)).toBe(rest)
})

test('Back puts the ball down in the home page and it is in sight all the way', async ({
  page,
}) => {
  const alive = () =>
    page.waitForFunction(() => document.documentElement.classList.contains('hidup'))
  // The engine takes the painted ball away. While the picture of the page still changes, nothing
  // would be left of it.
  await page.addInitScript(() => {
    const seen = { frames: 0, gone: 0 }
    Object.assign(window, { seen })
    const look = () => {
      const classes = document.documentElement?.classList
      if (classes?.contains('jembatan')) {
        seen.frames++
        if (classes.contains('hidup')) seen.gone++
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  const way = () =>
    page.evaluate(() => (window as unknown as { seen: { frames: number; gone: number } }).seen)

  await open(page)
  await page.locator('#pairdraw').evaluate((element) => {
    const { offsetTop, offsetHeight } = element as HTMLElement
    window.scrollTo(0, offsetTop + (offsetHeight - innerHeight) * 0.7)
  })
  await comesToRest(page, 'pairdraw')
  const before = await ball(page)
  await page.getByRole('link', { name: 'Pairdraw, lihat halamannya' }).click()
  await expect(page).toHaveURL(/\/pairdraw$/)
  await alive()
  await comesToRest(page, 'pairdraw-mula')
  const there = await way()
  expect(there.frames).toBeGreaterThan(0)
  expect(there.gone).toBe(0)

  await page.goBack()
  await expect(page).toHaveURL(/:\d+\/$/)
  await alive()
  await comesToRest(page, 'pairdraw')
  const after = await ball(page)
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(3)
  const back = await way()
  expect(back.frames).toBeGreaterThan(0)
  expect(back.gone).toBe(0)
})

test('with reduced motion every control shows its result at once', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: LAPTOP })
  await page.goto('/pairdraw')
  const frame = page.getByRole('slider', { name: 'Tarik bingkai, agen yang ngisi' })
  await expect(frame).toHaveAttribute('aria-valuetext', 'belum ada bingkai')
  await frame.press('End')
  await expect(frame).toHaveAttribute('aria-valuetext', /^bingkai \d+ × \d+$/)
  await expect(section(page, 'mula').locator('[data-bingkai]')).toBeVisible()

  await page.locator('[data-format="pdf"]').click()
  await expect(section(page, 'berkas').locator('[data-huruf]')).toHaveText('pdf')

  await page.getByRole('textbox', { name: 'Tulis yang mau digambar' }).fill('bikin layar resep')
  await page.getByRole('button', { name: 'Kirim: bikin layar resep' }).click()
  await expect(news(page, 'agen')).toHaveText('Selesai digambar: bikin layar resep')

  const end = page.getByRole('slider', { name: 'Tarik ujung kurva' })
  const rest = await curve(page)
  await end.press('End')
  expect(await curve(page)).not.toBe(rest)
  await end.press('Home')
  expect(await curve(page)).toBe(rest)
  await page.close()
})

for (const width of [320, PHONE.width]) {
  test(`no title lies on the brand in the bar at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 })
    await open(page, { path: '/pairdraw' })
    const found = await page.evaluate(async () => {
      const brand = document.querySelector('.bar-merek') as HTMLElement
      const logo = [...brand.children].map((part) => part.getBoundingClientRect())
      // Line by line; a line is higher than its letters.
      const covered = (title: Element) => {
        const range = document.createRange()
        range.selectNodeContents(title)
        return [...range.getClientRects()].some(({ left, right, top, bottom, height }) =>
          logo.some(
            (part) =>
              left < part.right &&
              right > part.left &&
              top + height * 0.12 < part.bottom &&
              bottom - height * 0.12 > part.top,
          ),
        )
      }
      const bad: string[] = []
      for (const title of document.querySelectorAll('main h2')) {
        const from = title.getBoundingClientRect().top + scrollY
        // The way of a title past the brand, a few pixels at a time.
        for (let y = from - 70; y < from; y += 4) {
          window.scrollTo(0, y)
          await new Promise(requestAnimationFrame)
          if (!covered(title)) continue
          await new Promise((wait) => setTimeout(wait, 150))
          if (Number(getComputedStyle(brand).opacity) > 0.05) bad.push(`${title.textContent}: ${y}`)
        }
      }
      return bad
    })
    expect(found).toEqual([])
  })
}

for (const [system, userAgent, button, steps] of [
  [
    'windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/159.0',
    'Unduh untuk Windows',
    /^Windows 10/,
  ],
  ['linux', 'Mozilla/5.0 (X11; Linux x86_64) Chrome/159.0', 'Unduh untuk Linux', /^AppImage/],
  [
    'mac',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/159.0',
    'Unduh untuk Mac',
    /^macOS 13/,
  ],
  [
    'mac',
    'Mozilla/5.0 (Linux; Android 16; Pixel 10) Chrome/159.0 Mobile',
    'Unduh untuk Mac',
    /^macOS 13/,
  ],
] as const) {
  test(`offers ${button} on ${userAgent.slice(13, 32)}`, async ({ browser }) => {
    // Also without motion, which leaves the script before the first paint early.
    const context = await browser.newContext({ userAgent, reducedMotion: 'reduce' })
    const page = await context.newPage()
    for (const path of ['/', '/pairdraw']) {
      await page.goto(path)
      const shown = page.getByRole('link', { name: /^Unduh untuk/ })
      for (const link of await shown.all()) {
        await expect(link).toHaveText(button)
        await expect(link).toHaveAttribute('href', `/unduh/pairdraw/${system}`)
      }
      await expect(shown).toHaveCount(path === '/' ? 1 : 2)
    }
    await expect(page.locator('.syarat p:visible')).toHaveText(steps)
    const all = page.getByRole('list', { name: 'Semua unduhan' }).getByRole('link')
    await expect(all).toHaveText(['Mac Apple Silicon', 'Mac Intel', 'Windows', 'Linux'])
    await context.close()
  })
}
