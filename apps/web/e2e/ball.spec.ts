import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { AT_CHECK, away, ball, card, comesToRest, LAPTOP, open, PHONE, scrollTo } from './page'

type Step = { x: number; y: number }

/** A real finger, through the protocol of the browser. */
async function finger(page: Page) {
  const client = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Step[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  return {
    down: (at: Step) => send('touchStart', [at]),
    move: (at: Step) => send('touchMove', [at]),
    up: () => send('touchEnd', []),
  }
}

async function mouse(page: Page) {
  return {
    down: async ({ x, y }: Step) => {
      await page.mouse.move(x, y)
      await page.mouse.down()
    },
    move: ({ x, y }: Step) => page.mouse.move(x, y),
    up: () => page.mouse.up(),
  }
}

/** Follows the ball until it is home and tells the furthest it went and what it bounced off. */
const flight = (page: Page) =>
  page.evaluate(async () => {
    const element = document.querySelector('#bola') as Element
    const seen: { x: number; y: number; r: number }[] = []
    const start = performance.now()
    while (performance.now() - start < 1500) {
      const box = element.getBoundingClientRect()
      seen.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, r: box.width / 2 })
      await new Promise(requestAnimationFrame)
    }
    const turns = seen.filter((spot, i) => {
      const [before, after] = [seen[i - 1], seen[i + 1]]
      return before && after && (spot.x - before.x) * (after.x - spot.x) < -1
    })
    return {
      inside: seen.every(
        ({ x, y, r }) =>
          x >= r - 2 && x <= innerWidth - r + 2 && y >= r - 2 && y <= innerHeight - r + 2,
      ),
      bouncedAtTheRight: turns.some(({ x, r }) => x > innerWidth - r - 40),
    }
  })

for (const [name, viewport, hand] of [
  ['mouse, 1440', LAPTOP, mouse],
  ['finger, 390', PHONE, finger],
] as const) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: hand === finger })

    test('grabs the ball, which follows the hand', async ({ page }) => {
      await open(page)
      const from = await ball(page)
      const pointer = await hand(page)
      await pointer.down(from)
      for (let i = 1; i <= 6; i++) await pointer.move({ x: from.x + i * 10, y: from.y - i * 20 })
      await expect
        .poll(async () =>
          Math.hypot((await ball(page)).x - from.x - 60, (await ball(page)).y - from.y + 120),
        )
        .toBeLessThan(2)
      await expect(page.evaluate(() => scrollY)).resolves.toBe(0)
      await pointer.up()
      await comesToRest(page, 'beranda')
    })

    test('throws it against the edge of the window; it bounces and comes home', async ({
      page,
    }) => {
      await open(page)
      const from = await ball(page)
      const pointer = await hand(page)
      await pointer.down(from)
      for (let i = 1; i <= 5; i++) {
        await pointer.move({ x: from.x + i * viewport.width * 0.05, y: from.y - i * 24 })
        await page.waitForTimeout(12)
      }
      await pointer.up()
      const { inside, bouncedAtTheRight } = await flight(page)
      expect(inside).toBe(true)
      expect(bouncedAtTheRight).toBe(true)
      await comesToRest(page, 'beranda')
    })

    test('pulls it up the check and lets go: Yoga clocks in again', async ({ page }) => {
      await open(page)
      await expect(card(page)).toContainText('Belum absen')
      await scrollTo(page, AT_CHECK)
      await comesToRest(page, 'kerja')
      await expect(card(page)).toContainText('Hadir')

      const from = await ball(page)
      const pointer = await hand(page)
      await pointer.down(from)
      const step = viewport.width * 0.045
      for (let i = 1; i <= 8; i++)
        // Flatter than the arm: the hand goes through the check, the ball must not.
        await pointer.move({ x: from.x + i * step * 1.2, y: from.y - i * step * 0.9 })
      await expect(card(page)).toContainText('Belum absen')
      await expect(card(page).locator('[data-jam]')).not.toHaveText('07:54')
      await page.waitForTimeout(120)
      await page.evaluate(() => {
        // Along an arm of 45 degrees x + y stays the same; below the arm it is more.
        const watch = () => {
          const { x, y, width } = (
            document.querySelector('#bola') as HTMLElement
          ).getBoundingClientRect()
          const most = Math.max(Number(document.body.dataset.deepest ?? 0), x + y + width)
          document.body.dataset.deepest = String(most)
          requestAnimationFrame(watch)
        }
        watch()
      })
      await pointer.up()
      await expect(card(page)).toContainText('Hadir', { timeout: 4000 })
      const deepest = await page.evaluate(() => Number(document.body.dataset.deepest))
      expect(deepest).toBeLessThan(from.x + from.y + 12)
      await expect(card(page).locator('[data-jam]')).toHaveText('07:54')
      await comesToRest(page, 'kerja')
    })
  })
}

test('letters it hits hop up and stand again where they were', async ({ page }) => {
  await open(page)
  const lefts = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.beranda [data-huruf]')].map(
        (letter) => letter.getBoundingClientRect().left,
      ),
    )
  const before = await lefts()
  await page.evaluate(() => {
    const seen = new Set<Element>()
    const watch = () => {
      for (const letter of document.querySelectorAll('.beranda [data-huruf]')) {
        if (new DOMMatrix(getComputedStyle(letter).transform).m42 < -4) seen.add(letter)
      }
      document.body.dataset.hopped = String(seen.size)
      requestAnimationFrame(watch)
    }
    watch()
  })
  const from = await ball(page)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let i = 1; i <= 5; i++) await page.mouse.move(from.x - i * 8, from.y - i * 50)
  await page.mouse.up()
  await expect
    .poll(() => page.evaluate(() => Number(document.body.dataset.hopped)))
    .toBeGreaterThan(0)
  await comesToRest(page, 'beranda')
  await page.waitForTimeout(700)
  const after = await lefts()
  for (const [i, left] of before.entries()) expect(after[i]).toBeCloseTo(left, 0)
})

test('Enter and Space push the ball', async ({ page }) => {
  await open(page)
  for (const key of ['Enter', 'Space']) {
    const button = page.getByRole('button', { name: 'Dorong bola' })
    await button.focus()
    const rest = await ball(page)
    await page.keyboard.press(key)
    await expect.poll(async () => rest.y - (await ball(page)).y).toBeGreaterThan(60)
    await comesToRest(page, 'beranda')
  }
})

test('on the check it is a slider for arrow keys, Home, End and Enter', async ({ page }) => {
  await open(page)
  await scrollTo(page, AT_CHECK)
  await comesToRest(page, 'kerja')
  const slider = page.getByRole('slider', { name: /Tarik bola/ })
  await slider.focus()
  await expect(slider).toHaveAttribute('aria-valuetext', 'Hadir, 07:54')

  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuenow', '30')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Belum absen')
  await expect(card(page)).toContainText('Belum absen')
  await page.keyboard.press('End')
  await expect(slider).toHaveAttribute('aria-valuenow', '100')
  await page.keyboard.press('Home')
  await expect(card(page)).toContainText('Hadir')
  await comesToRest(page, 'kerja')

  await page.keyboard.press('End')
  await expect(card(page)).toContainText('Belum absen')
  await page.keyboard.press('Enter')
  await expect(card(page)).toContainText('Hadir')
  await comesToRest(page, 'kerja')
  await expect(slider).toHaveAttribute('aria-valuenow', '0')
  await expect(page.evaluate(() => scrollY)).resolves.toBe(Math.round(AT_CHECK * 900))
})

test('scrolling back up the check takes the result away, forward brings it back', async ({
  page,
}) => {
  await open(page)
  await scrollTo(page, AT_CHECK)
  await expect(card(page)).toContainText('Hadir')
  await scrollTo(page, 1.3)
  await expect(card(page)).toContainText('Belum absen')
  await scrollTo(page, AT_CHECK)
  await expect(card(page)).toContainText('Hadir')
  await scrollTo(page, 3)
  await expect(card(page)).toContainText('Hadir')
})

test('a thrown ball comes home when the visitor scrolls on', async ({ page }) => {
  await open(page)
  const from = await ball(page)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 100, from.y - 300, { steps: 4 })
  await page.mouse.up()
  await scrollTo(page, AT_CHECK)
  await comesToRest(page, 'kerja')
})

test('a jump over many screens is one arc of at most 0.8 s', async ({ page }) => {
  await open(page)
  const took = await page.evaluate(async () => {
    const goal = document.querySelector('[data-adegan="awet"]') as HTMLElement
    const station = goal.querySelector('[data-stasiun]') as Element
    window.scrollTo(0, goal.offsetTop)
    const start = performance.now()
    for (;;) {
      await new Promise(requestAnimationFrame)
      const a = (document.querySelector('#bola') as Element).getBoundingClientRect()
      const b = station.getBoundingClientRect()
      const far = Math.hypot(
        a.x + a.width / 2 - b.x - b.width / 2,
        a.y + a.height / 2 - b.y - b.height / 2,
      )
      if (far < 2 || performance.now() - start > 3000) return performance.now() - start
    }
  })
  expect(took).toBeGreaterThan(550)
  expect(took).toBeLessThan(800)
})

test('a tap on a logo takes page and ball there in under 900 ms', async ({ page }) => {
  await open(page)
  const took = await page.evaluate(async () => {
    const start = performance.now()
    ;(document.querySelector('.bar nav a[href="#awet"]') as HTMLElement).click()
    const ball = document.querySelector('#bola') as Element
    const station = document.querySelector('[data-adegan="awet"] [data-stasiun]') as Element
    for (;;) {
      await new Promise(requestAnimationFrame)
      const a = ball.getBoundingClientRect()
      const b = station.getBoundingClientRect()
      const far = Math.hypot(
        a.x + a.width / 2 - b.x - b.width / 2,
        a.y + a.height / 2 - b.y - b.height / 2,
      )
      if (far < 4 || performance.now() - start > 3000) return performance.now() - start
    }
  })
  expect(took).toBeLessThan(900)
  await expect(page).toHaveURL(/#awet$/)
  await expect(page.locator('.bar nav a[href="#awet"]')).toHaveAttribute('aria-current', 'true')
})

test('stays on its station after a resize', async ({ page }) => {
  await open(page)
  await scrollTo(page, AT_CHECK)
  await comesToRest(page, 'kerja')
  for (const size of [PHONE, { width: 768, height: 1024 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(size)
    await page.evaluate((screens) => window.scrollTo(0, innerHeight * screens), AT_CHECK)
    await comesToRest(page, 'kerja')
    expect(await away(page, 'kerja')).toBeLessThan(1.5)
  }
})
