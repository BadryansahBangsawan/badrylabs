/** /catatkerja: one working day, worked through by the ball. */
import type { Page } from '@playwright/test'
import { HARI, KASBON, rupiah, SLIP } from '../src/pages/catatkerja/hari'
import { expect, test } from './fixtures'
import { finger, mouse } from './hands'
import { away, ball, card, comesToRest, LAPTOP, open, PHONE } from './page'

interface Shift {
  value: number
}
interface Total {
  total: number
}

test.describe.configure({ mode: 'parallel' })

const SCENES = ['masuk', 'kasbon', 'pulang', 'gajian'] as const
const SIZES = [PHONE, { width: 768, height: 1024 }, LAPTOP, { width: 1920, height: 1080 }]

/** Scrolls as a wheel does until the resting place of a scene is in the window. */
async function visit(page: Page, scene: string) {
  await page.evaluate(async (id) => {
    const section = document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
    const spot = (section.querySelector('[data-stasiun]') as Element).getBoundingClientRect()
    const last = document.documentElement.scrollHeight - innerHeight
    const low = scrollY + spot.bottom + 24 - innerHeight
    const end = id === 'masuk' ? 0 : Math.min(Math.max(section.offsetTop, low), last)
    while (Math.abs(end - scrollY) > 1) {
      window.scrollTo(0, scrollY + Math.sign(end - scrollY) * Math.min(90, Math.abs(end - scrollY)))
      await new Promise(requestAnimationFrame)
    }
  }, scene)
  await comesToRest(page, scene)
}

/** A place on the ball that a hand can reach. */
const grip = async (page: Page) => {
  const { x, y, r } = await ball(page)
  const { width, height } = page.viewportSize() ?? LAPTOP
  return { x: Math.min(x, width - 24), y: Math.min(y + r * 0.3, height - 12) }
}

async function tap(page: Page) {
  const { x, y } = await grip(page)
  await page.mouse.click(x, y)
}

const time = (page: Page, scene: string) =>
  page
    .locator(`[data-adegan="${scene}"] .jam > [aria-hidden]`)
    .evaluateAll((all) => all.map((figure) => figure.textContent).join(''))

test('the sums of the day are right', () => {
  const advances = KASBON.jumlah * KASBON.hari.length
  expect(SLIP[2]).toBe(-advances)
  expect(SLIP.reduce((sum, amount) => sum + amount, 0)).toBe(2_650_000)
  for (const { dari, sampai } of HARI) expect(sampai).toBeGreaterThan(dari)
})

for (const viewport of SIZES) {
  test(`the ball rests in every scene, down and up again, at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await open(page, { path: '/catatkerja' })
    for (const scene of [...SCENES, ...[...SCENES].reverse()]) await visit(page, scene)
  })
}

for (const viewport of [PHONE, LAPTOP]) {
  test.describe(`at ${viewport.width}`, () => {
    test.use({ viewport })

    test('a tap clocks in and the phone says so', async ({ page }) => {
      await open(page, { path: '/catatkerja' })
      await comesToRest(page, 'masuk')
      await expect(card(page)).toContainText('Absen masuk')
      await tap(page)
      await expect(card(page)).toContainText('Hadir')
      await expect(page.locator('.masuk [data-kabar]')).toHaveText('Hadir, 07.54')
      await comesToRest(page, 'masuk')
      await expect(card(page)).toContainText('Hadir')
    })

    test('every tap takes one advance off the balance, then all are back', async ({ page }) => {
      await open(page, { path: '/catatkerja' })
      await visit(page, 'kasbon')
      const balance = page.locator('[data-sisa]')
      const pieces = page.locator('[data-potongan]:not([aria-hidden])')
      await expect(balance).toHaveText(rupiah(600_000))
      for (const left of [2, 1, 0]) {
        await tap(page)
        await expect(balance).toHaveText(rupiah(left * KASBON.jumlah))
        await expect(pieces).toHaveCount(left)
        await comesToRest(page, 'kasbon')
      }
      await expect(page.locator('.kasbon [data-kabar]')).toHaveText('Lunas')
      await tap(page)
      await expect(balance).toHaveText(rupiah(600_000))
      await expect(pieces).toHaveCount(3)
      await comesToRest(page, 'kasbon')
    })

    test('the sun is pulled back through the day and sets again', async ({ page }) => {
      await open(page, { path: '/catatkerja' })
      await visit(page, 'pulang')
      expect(await time(page, 'pulang')).toBe('17.02')
      const hand = await mouse(page)
      const from = await grip(page)
      await hand.down(from)
      for (let i = 1; i <= 12; i++) {
        await hand.move({ x: from.x - (from.x - viewport.width * 0.3) * (i / 12), y: from.y - 60 })
        await page.waitForTimeout(16)
      }
      await expect.poll(() => time(page, 'pulang')).toMatch(/^(0[6-9]|1[0-2])\./)
      const clip = await page
        .locator('[data-orang]')
        .first()
        .evaluate((bar) => getComputedStyle(bar).clipPath)
      expect(clip).toContain('inset')
      await hand.up()
      await comesToRest(page, 'pulang')
      await expect.poll(() => time(page, 'pulang')).toBe('17.02')
    })

    test('a tap runs the day once more', async ({ page }) => {
      await open(page, { path: '/catatkerja' })
      await visit(page, 'pulang')
      await tap(page)
      await expect.poll(() => time(page, 'pulang'), { intervals: [30] }).toMatch(/^0[67]\./)
      await comesToRest(page, 'pulang')
      await expect.poll(() => time(page, 'pulang')).toBe('17.02')
    })

    test('the ball lands as the check, and the slip adds up', async ({ page }) => {
      await open(page, { path: '/catatkerja' })
      await visit(page, 'gajian')
      await expect(page.locator('.gajian')).toHaveAttribute('data-cap', '')
      const net = page.locator('[data-bersih]')
      await expect(net).toHaveText(rupiah(2_650_000))
      await tap(page)
      await expect.poll(() => net.textContent(), { intervals: [30] }).not.toBe(rupiah(2_650_000))
      await comesToRest(page, 'gajian')
      await expect(net).toHaveText(rupiah(2_650_000))
    })

    for (const [kind, make] of [
      ['mouse', mouse],
      ['finger', finger],
    ] as const) {
      test(`thrown with the ${kind}, it comes back in every scene`, async ({ browser }) => {
        const context = await browser.newContext({ viewport, hasTouch: kind === 'finger' })
        const page = await context.newPage()
        await open(page, { path: '/catatkerja' })
        const hand = await make(page)
        for (const scene of SCENES) {
          await visit(page, scene)
          const from = await grip(page)
          await hand.down(from)
          // Longer than a tap, so that a finger takes it instead of scrolling.
          await page.waitForTimeout(260)
          for (let i = 1; i <= 6; i++) {
            await hand.move({ x: from.x - i * 18, y: from.y - i * 16 })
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
      await open(page, { path: '/catatkerja' })
      const control = page.locator('#bola')
      await comesToRest(page, 'masuk')
      await expect(control).toHaveAccessibleName('Absen masuk')
      await control.focus()
      await page.keyboard.press('Enter')
      await expect(card(page)).toContainText('Hadir')

      await visit(page, 'kasbon')
      await expect(control).toHaveAccessibleName('Potong satu kasbon')
      await control.focus()
      await page.keyboard.press('Space')
      await expect(page.locator('[data-sisa]')).toHaveText(rupiah(400_000))

      await visit(page, 'pulang')
      await expect(control).toHaveRole('slider')
      await expect(control).toHaveAttribute('aria-valuetext', '17.02')
      await control.focus()
      for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft')
      await expect.poll(() => time(page, 'pulang')).not.toBe('17.02')
      expect(await control.getAttribute('aria-valuetext')).not.toBe('17.02')

      await visit(page, 'gajian')
      await expect(control).toHaveAccessibleName('Cap slip gajinya')
    })

    test('no word lies on the brand while the page scrolls', async ({ page }) => {
      await open(page, { path: '/catatkerja' })
      const covered = await page.evaluate(async () => {
        const brand = document.querySelector('.bar-merek') as HTMLElement
        const mark = (brand.querySelector('svg') as Element).getBoundingClientRect()
        const { left, right } = brand.getBoundingClientRect()
        const words = document.querySelectorAll(
          'main :is(h1, h2, p, b, dt, dd, li, .tombol, .kartu-muka[aria-hidden="false"] span):not(.hanya-suara)',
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

test('the clock that runs shifts nothing on the page', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await page.addInitScript(() => {
    const seen = { total: 0 }
    Object.assign(window, { seen })
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) seen.total += (entry as unknown as Shift).value
    }).observe({ type: 'layout-shift', buffered: true })
  })
  await open(page, { path: '/catatkerja' })
  for (const scene of SCENES) await visit(page, scene)
  const total = await page.evaluate(() => (window as unknown as { seen: Total }).seen.total)
  expect(total).toBeLessThan(0.02)
})

test('nothing is drawn while nothing moves', async ({ page }) => {
  await open(page, { path: '/catatkerja' })
  for (const scene of SCENES) {
    await visit(page, scene)
    await page.waitForTimeout(1300)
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

test('reduced motion: the same controls, and nothing travels', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: PHONE })
  await page.goto('/catatkerja')
  await expect(card(page)).toContainText('Hadir')
  const clock = page.getByRole('button', { name: 'Absen masuk' })
  await clock.click()
  await expect(card(page)).toContainText('Belum')
  await clock.click()
  await expect(card(page)).toContainText('Hadir')

  const knock = page.getByRole('button', { name: 'Potong satu kasbon' })
  for (const left of [400_000, 200_000, 0, 600_000]) {
    await knock.click()
    await expect(page.locator('[data-sisa]')).toHaveText(rupiah(left))
  }
  expect(await time(page, 'pulang')).toBe('17.02')
  await expect(page.locator('[data-bersih]')).toHaveText(rupiah(2_650_000))
  await expect(page.locator('.slip .cap svg')).toBeVisible()
  await page.close()
})

test('without script every word and picture of the day is there', async ({ browser }) => {
  for (const [path, words] of [
    [
      '/catatkerja',
      ['Selfie, langsung masuk', 'Dipotong pas gajian, yang lama dulu.', 'Gaji bersih'],
    ],
    ['/en/catatkerja', ['Selfie, clocked in', 'Taken from the next pay, oldest first.', 'Net pay']],
  ] as const) {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: PHONE })
    await page.goto(path)
    for (const word of words) await expect(page.getByText(word)).toBeVisible()
    await expect(page.locator('.kartu-hadir')).toBeVisible()
    await expect(page.locator('[data-orang]')).toHaveCount(HARI.length)
    await expect(page.locator('.slip .cap svg')).toBeVisible()
    await page.close()
  }
})
