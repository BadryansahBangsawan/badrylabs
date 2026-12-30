/** /awet: a dive on one cord, from the surface to the floor. */
import type { Page } from '@playwright/test'
import { BATAS, gb, SAMPAH, SEMUA, UKURAN } from '../src/pages/awet/isi'
import { expect, test } from './fixtures'
import { finger, mouse } from './hands'
import { away, ball, comesToRest, LAPTOP, open, PHONE } from './page'

test.describe.configure({ mode: 'parallel' })

const SCENES = ['awet-mula', 'awet-dangkal', 'awet-dalam', 'awet-dasar'] as const
const SIZES = [PHONE, { width: 768, height: 1024 }, LAPTOP, { width: 1920, height: 1080 }]

/** Scrolls as a wheel does until the resting place of a scene is in the middle of the window. */
async function visit(page: Page, scene: string) {
  await page.evaluate(async (id) => {
    const spot = document.querySelector(`[data-adegan="${id}"] [data-stasiun]`) as Element
    const { top, height } = spot.getBoundingClientRect()
    const last = document.documentElement.scrollHeight - innerHeight
    const middle = scrollY + top + height / 2 - innerHeight * 0.55
    const end = id === 'awet-mula' ? 0 : Math.min(middle, last)
    while (Math.abs(end - scrollY) > 1) {
      window.scrollTo(0, scrollY + Math.sign(end - scrollY) * Math.min(90, Math.abs(end - scrollY)))
      await new Promise(requestAnimationFrame)
    }
  }, scene)
  await comesToRest(page, scene)
}

async function tap(page: Page) {
  const { x, y, r } = await ball(page)
  await page.mouse.click(x, y - r * 0.3)
}

const title = (page: Page) => page.locator('.awet-dangkal [data-sisa]')
const junk = (page: Page) => page.locator('[data-gelembung]:visible')
const news = (page: Page, scene: string) => page.locator(`.${scene} [data-kabar]`)

/** Where the water stands: its top edge in the window. */
const water = (page: Page) =>
  page.locator('.awet-air').evaluate((air) => air.getBoundingClientRect().top)

/** The part of the panel that is out of the notch, 0 to 1. */
const panel = (page: Page) =>
  page.locator('[data-panel]').evaluate((element) => {
    const low = /inset\(\S+ \S+ ([\d.]+)%/.exec(getComputedStyle(element).clipPath)
    return 1 - Number(low?.[1] ?? 0) / 100
  })

/** The end of the cord, in the window. */
const cordEnd = (page: Page) =>
  page.locator('[data-tali-awet]').evaluate((path) => {
    const line = path as SVGPathElement
    const { x, y } = line.getPointAtLength(line.getTotalLength())
    return { x, y }
  })

test('the junk adds up', () => {
  expect(SEMUA).toBe(283)
  expect(gb(SEMUA, 'id')).toBe('28,3 GB')
  expect(gb(SEMUA, 'en')).toBe('28.3 GB')
})

for (const viewport of SIZES) {
  test(`one ball on one cord, down and up again, at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await open(page, { path: '/awet' })
    for (const scene of [...SCENES, ...[...SCENES].reverse()]) {
      await visit(page, scene)
      const [end, at] = await Promise.all([cordEnd(page), ball(page)])
      expect(Math.hypot(end.x - at.x, end.y - at.y), scene).toBeLessThan(2)
    }
    await expect(page.locator('.awet-tali:visible')).toHaveCount(0)
  })
}

for (const viewport of [PHONE, LAPTOP]) {
  test.describe(`at ${viewport.width}`, () => {
    test.use({ viewport })

    test('the ball pulls the water over the title and stays there', async ({ page }) => {
      await open(page, { path: '/awet' })
      await comesToRest(page, 'awet-mula')
      const before = await water(page)
      const from = await ball(page)
      const hand = await mouse(page)
      await hand.down(from)
      for (let i = 1; i <= 12; i++) {
        await hand.move({ x: from.x, y: from.y - i * from.r * 0.2 })
        await page.waitForTimeout(16)
      }
      await expect(page.locator('#bola')).toHaveAttribute('data-tarik', '')
      await hand.up()
      await comesToRest(page, 'awet-mula')
      const limit = Number(await page.locator('#bola').getAttribute('aria-valuenow'))
      expect(limit).toBeGreaterThanOrEqual(90)
      await expect.poll(() => water(page)).toBeLessThan(before - from.r)
      // Down the page and back: the limit is what it was.
      await visit(page, 'awet-dangkal')
      await visit(page, 'awet-mula')
      await expect(page.locator('#bola')).toHaveAttribute('aria-valuenow', String(limit))
    })

    test('junk is looked at first and only then thrown away', async ({ page }) => {
      await open(page, { path: '/awet' })
      await visit(page, 'awet-dangkal')
      const control = page.locator('#bola')
      let left = SEMUA
      for (const { nama, isi, gb: size } of SAMPAH) {
        await expect(control).toHaveAccessibleName(`Lihat ${nama.id}`)
        await tap(page)
        await expect(news(page, 'awet-dangkal')).toHaveText(
          `${nama.id}: ${isi.id}, ${gb(size, 'id')}`,
        )
        await expect(title(page)).toHaveText(gb(left, 'id'))
        await comesToRest(page, 'awet-dangkal')
        await expect(control).toHaveAccessibleName(`Buang ${nama.id}`)
        await tap(page)
        left -= size
        await expect(title(page)).toHaveText(gb(left, 'id'))
        await comesToRest(page, 'awet-dangkal')
      }
      await expect(junk(page)).toHaveCount(0)
      await expect(page.locator('.awet-dangkal h2')).toContainText('udah bersih')
      await tap(page)
      await expect(junk(page)).toHaveCount(SAMPAH.length)
      await expect(title(page)).toHaveText('28,3 GB')
      await expect(page.locator('.awet-dangkal h2')).toContainText('ngapung sendiri')
    })

    test('one grab only looks, however often it bumps', async ({ page }) => {
      await open(page, { path: '/awet' })
      await visit(page, 'awet-dangkal')
      const twins = page.locator('[data-gelembung="kembar"]')
      const bumpTwice = async () => {
        const from = await ball(page)
        const box = await twins.boundingBox()
        if (!box) throw new Error('the bubble is gone')
        const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        for (const end of [to, from, to, from]) {
          await page.mouse.move(end.x, end.y, { steps: 12 })
          await page.waitForTimeout(250)
        }
        await page.mouse.up()
        await comesToRest(page, 'awet-dangkal')
      }
      await bumpTwice()
      await expect(twins).toContainText('12 salinan')
      await expect(title(page)).toHaveText('28,3 GB')
      await bumpTwice()
      await expect(twins).toBeHidden()
    })

    test('a bubble answers a tap on itself', async ({ page }) => {
      await open(page, { path: '/awet' })
      await visit(page, 'awet-dangkal')
      const twins = page.locator('[data-gelembung="kembar"]')
      await twins.click()
      await expect(twins).toContainText('12 salinan')
      await expect(title(page)).toHaveText('28,3 GB')
      await twins.click()
      await expect(twins).toBeHidden()
      await expect(title(page)).toHaveText('24,9 GB')
    })

    test('the panel goes into the notch and comes out with the ball', async ({ page }) => {
      await open(page, { path: '/awet' })
      expect(await panel(page)).toBeLessThan(0.15)
      await visit(page, 'awet-dalam')
      await expect.poll(() => panel(page)).toBe(1)
      await tap(page)
      await expect.poll(() => panel(page), { intervals: [30] }).toBeLessThan(0.5)
      await comesToRest(page, 'awet-dalam')
      await expect.poll(() => panel(page)).toBe(1)
      await expect(news(page, 'awet-dalam')).toHaveText(
        UKURAN.map(({ nama, nilai }) => `${nama.id} ${nilai.id}`).join(', '),
      )
    })

    test('a tap on the floor pulls the ball back to the surface', async ({ page }) => {
      await open(page, { path: '/awet' })
      await visit(page, 'awet-dasar')
      await tap(page)
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
      await comesToRest(page, 'awet-mula')
    })

    for (const [kind, make] of [
      ['mouse', mouse],
      ['finger', finger],
    ] as const) {
      test(`thrown with the ${kind}, it comes back in every scene`, async ({ browser }) => {
        const context = await browser.newContext({ viewport, hasTouch: kind === 'finger' })
        const page = await context.newPage()
        await open(page, { path: '/awet' })
        const hand = await make(page)
        for (const scene of SCENES) {
          await visit(page, scene)
          const from = await ball(page)
          await hand.down(from)
          for (let i = 1; i <= 6; i++) {
            await hand.move({ x: from.x - i * 18, y: from.y - i * 14 })
            await page.waitForTimeout(16)
          }
          expect(await away(page, scene), scene).toBeGreaterThan(20)
          await hand.up()
          await comesToRest(page, scene)
        }
        await context.close()
      })
    }

    test('the keyboard does it all', async ({ page }) => {
      await open(page, { path: '/awet' })
      const control = page.locator('#bola')
      await comesToRest(page, 'awet-mula')
      await expect(control).toHaveRole('slider')
      await expect(control).toHaveAccessibleName('Tarik batas ngecas')
      await expect(control).toHaveAttribute('aria-valuetext', '80%')
      await control.focus()
      const before = await water(page)
      await page.keyboard.press('ArrowUp')
      await page.keyboard.press('ArrowUp')
      await expect(control).toHaveAttribute('aria-valuetext', '90%')
      await expect.poll(() => water(page)).toBeLessThan(before - 20)
      await page.keyboard.press('Home')
      await expect(control).toHaveAttribute('aria-valuetext', `${BATAS.rendah}%`)
      await page.keyboard.press('End')
      await expect(control).toHaveAttribute('aria-valuetext', `${BATAS.tinggi}%`)

      await visit(page, 'awet-dangkal')
      await control.focus()
      await page.keyboard.press('Enter')
      await expect(news(page, 'awet-dangkal')).toContainText('DerivedData')
      const log = page.locator('[data-gelembung="log"]')
      await log.focus()
      await page.keyboard.press('Enter')
      await expect(log).toHaveAccessibleName('1,1 GB 214 file , Log, buang')
      await page.keyboard.press('Space')
      await expect(log).toBeHidden()
      await expect(page.locator('[data-gelembung="xcode"]')).toBeFocused()

      await visit(page, 'awet-dalam')
      await expect(control).toHaveAccessibleName('Lirik panel di notch')
      await control.focus()
      await page.keyboard.press('Space')
      await expect.poll(() => panel(page), { intervals: [30] }).toBeLessThan(0.5)
      await expect(news(page, 'awet-dalam')).toContainText('GB kosong 17,8')

      await visit(page, 'awet-dasar')
      await expect(control).toHaveAccessibleName('Tarik bola ke permukaan')
      await control.focus()
      await page.keyboard.press('Enter')
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
      await comesToRest(page, 'awet-mula')
    })

    test('no word lies on the brand while the page scrolls', async ({ page }) => {
      await open(page, { path: '/awet' })
      const covered = await page.evaluate(async () => {
        const brand = document.querySelector('.bar-merek') as HTMLElement
        const mark = (brand.querySelector('svg') as Element).getBoundingClientRect()
        const { left, right } = brand.getBoundingClientRect()
        const words = document.querySelectorAll(
          'main :is(h1, h2, p, b, .tombol, [data-gelembung], [data-panel]):not(.hanya-suara)',
        )
        const found = new Set<string>()
        const end = document.documentElement.scrollHeight - innerHeight
        for (let at = 0; at < end; at += 14) {
          window.scrollTo(0, at)
          await new Promise(requestAnimationFrame)
          await new Promise(requestAnimationFrame)
          if (Number(getComputedStyle(brand).opacity) < 0.3) continue
          for (const word of words) {
            const box = word.getBoundingClientRect()
            // The box of a line has some air above and below its letters.
            const over = box.top + 4 < mark.bottom && box.bottom - 4 > mark.top
            if (box.width && over && box.left < right && box.right > left) {
              found.add(`${at} ${word.textContent?.slice(0, 20)}`)
            }
          }
        }
        return [...found]
      })
      expect(covered).toEqual([])
    })
  })
}

test('nothing is drawn while nothing moves', async ({ page }) => {
  await open(page, { path: '/awet' })
  for (const scene of SCENES) {
    await visit(page, scene)
    await page.waitForTimeout(2600)
    const frames = await page.evaluate(async () => {
      const real = window.requestAnimationFrame
      let asked = 0
      window.requestAnimationFrame = (run) => {
        asked++
        return real.call(window, run)
      }
      await new Promise((done) => setTimeout(done, 400))
      window.requestAnimationFrame = real
      return asked
    })
    expect(frames, scene).toBe(0)
  }
})

test('from the floor, the Back button goes home', async ({ page }) => {
  await open(page)
  await page.locator('#awet').evaluate((section) => {
    const { offsetTop, offsetHeight } = section as HTMLElement
    window.scrollTo(0, offsetTop + (offsetHeight - innerHeight) * 0.7)
  })
  await comesToRest(page, 'awet')
  await page.getByRole('link', { name: 'Awet, lihat halamannya' }).click()
  await expect(page).toHaveURL(/\/awet$/)
  await page.waitForFunction(() => document.documentElement.classList.contains('hidup'))
  await visit(page, 'awet-dasar')
  await page.goBack()
  await expect(page).toHaveURL(/:\d+\/$/)
  await comesToRest(page, 'awet')
})

test('reduced motion: the same controls, and nothing travels', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: PHONE })
  await page.goto('/awet')
  const limit = page.getByRole('slider', { name: 'Tarik batas ngecas' })
  await expect(limit).toHaveAttribute('aria-valuetext', '80%')
  const before = await water(page)
  await limit.focus()
  await page.keyboard.press('ArrowUp')
  await expect(limit).toHaveAttribute('aria-valuetext', '85%')
  expect(await water(page)).toBeLessThan(before - 20)

  await page.getByRole('button', { name: 'Lihat Cache Xcode' }).click()
  await expect(title(page)).toHaveText('28,3 GB')
  await page.getByRole('button', { name: 'Buang Cache Xcode' }).click()
  await expect(title(page)).toHaveText('14,1 GB')
  await expect(junk(page)).toHaveCount(3)

  const eye = page.getByRole('button', { name: 'Lirik panel di notch' })
  expect(await panel(page)).toBe(1)
  await eye.click()
  expect(await panel(page)).toBeLessThan(0.15)
  await eye.click()
  expect(await panel(page)).toBe(1)

  await page.getByRole('button', { name: 'Balik ke permukaan' }).click()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await page.close()
})

test('without script every word and picture of the dive is there', async ({ browser }) => {
  for (const [path, words] of [
    [
      '/awet',
      ['28,3 GB', 'Dilihat dulu, baru dibuang.', 'GB kosong', 'Bentar lagi', 'macOS 14 ke atas.'],
    ],
    [
      '/en/awet',
      ['28.3 GB', 'You see it first, then it goes.', 'GB free', 'Surfacing', 'macOS 14 or later.'],
    ],
  ] as const) {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: PHONE })
    await page.goto(path)
    for (const word of words) await expect(page.getByText(word)).toBeVisible()
    await expect(page.locator('[data-bejana]')).toHaveCount(UKURAN.length)
    await expect(page.locator('.awet-tali:visible')).toHaveCount(SCENES.length)
    await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/BadryansahBangsawan/Awet',
    )
    await page.close()
  }
})
