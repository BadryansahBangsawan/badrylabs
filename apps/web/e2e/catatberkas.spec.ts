import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { finger, mouse, swipe } from './hands'
import { away, ball, comesToRest, LAPTOP, open, PHONE, scrollTo } from './page'

test.describe.configure({ mode: 'parallel' })

const id = (scene: string) => `catatberkas-${scene}`
const inside = (page: Page, scene: string, selector: string) =>
  page.locator(`[data-adegan="${id(scene)}"] ${selector}`)

/** Rolls the page to a scene as a visitor does, and waits for the ball. */
async function visit(page: Page, scene: string) {
  await open(page, { path: '/catatberkas' })
  const at = await page.evaluate(
    (name) =>
      (document.querySelector(`[data-adegan="${name}"]`) as HTMLElement).offsetTop / innerHeight,
    id(scene),
  )
  await scrollTo(page, at)
  await comesToRest(page, id(scene))
}

/** Takes the ball and lets go of it on the move; `far` is the way of the hand. */
async function fling(page: Page, far: { x: number; y: number }) {
  const hand = await (page.viewportSize()?.width === PHONE.width ? finger(page) : mouse(page))
  const { x, y } = await ball(page)
  await hand.down({ x, y })
  await page.waitForTimeout(160)
  for (let i = 1; i <= 6; i++) await hand.move({ x: x + (far.x * i) / 6, y: y + (far.y * i) / 6 })
  await hand.up()
}

/** Degrees each paper of the pile is turned by. */
const turns = (page: Page) =>
  page.locator('[data-kertas]').evaluateAll((papers) =>
    papers.map((paper) => {
      const { a, b } = new DOMMatrix(getComputedStyle(paper).transform)
      return Math.abs((Math.atan2(b, a) * 180) / Math.PI)
    }),
  )
const most = async (page: Page) => Math.max(...(await turns(page)))

/** Share of the page that still has the shadow, along the line at a height of the page. */
const shadow = async (page: Page) =>
  Number(await page.locator('#bola').getAttribute('aria-valuenow'))

const size = (page: Page) => inside(page, 'ukuran', '[data-hitung]')

for (const viewport of [PHONE, LAPTOP]) {
  const phone = viewport === PHONE
  test.describe(`at ${viewport.width}`, () => {
    test.use({ viewport, hasTouch: phone })

    test('the shutter: a tap straightens every paper from ID card to F4', async ({ page }) => {
      await open(page, { path: '/catatberkas' })
      expect(await turns(page)).toHaveLength(4)
      expect(Math.min(...(await turns(page)))).toBeGreaterThan(4)
      await (phone ? page.locator('#bola').tap() : page.locator('#bola').click())
      await expect.poll(() => most(page)).toBeLessThan(0.1)
      await expect(inside(page, 'mula', '[data-kabar]')).toHaveText(
        'KTP, struk, A4, dan F4 udah lurus',
      )
      // All of them lie beside each other, inside the window.
      const boxes = await page.locator('[data-kertas]').evaluateAll((all) =>
        all.map((one) => {
          const { left, right, top, bottom } = one.getBoundingClientRect()
          return { left, right, top, bottom }
        }),
      )
      for (const [i, a] of boxes.entries()) {
        expect(a.left).toBeGreaterThanOrEqual(0)
        expect(a.right).toBeLessThanOrEqual(viewport.width)
        for (const b of boxes.slice(i + 1)) {
          const apart =
            a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
          expect(apart).toBe(true)
        }
      }
    })

    test('the shutter: thrown at the pile it comes home and takes the picture', async ({
      page,
    }) => {
      await open(page, { path: '/catatberkas' })
      await fling(page, phone ? { x: 30, y: -170 } : { x: 420, y: -170 })
      await expect.poll(() => away(page, id('mula'))).toBeGreaterThan(80)
      await comesToRest(page, id('mula'))
      await expect.poll(() => most(page)).toBeLessThan(0.1)
    })

    test('the divider: dragged it wipes the shadow, thrown it stops on the page', async ({
      page,
    }) => {
      await visit(page, 'bayangan')
      const before = await shadow(page)
      const hand = await (phone ? finger(page) : mouse(page))
      const from = await ball(page)
      const way = phone ? -100 : -300
      await hand.down(from)
      for (let i = 1; i <= 8; i++) await hand.move({ x: from.x + (way * i) / 8, y: from.y })
      await page.waitForTimeout(200)
      await hand.up()
      await comesToRest(page, id('bayangan'))
      const wiped = await shadow(page)
      expect(wiped).toBeLessThan(before - 20)
      expect((await ball(page)).x).toBeLessThan(from.x + way * 0.7)

      await fling(page, { x: phone ? 60 : 200, y: 0 })
      await page.waitForTimeout(300)
      await comesToRest(page, id('bayangan'))
      expect(await shadow(page)).toBeGreaterThan(wiped + 10)
      const { x, r } = await ball(page)
      expect(x - r).toBeGreaterThanOrEqual(0)
      expect(x + r).toBeLessThanOrEqual(viewport.width)
    })

    test('the press: 2,4 MB becomes 198 KB, and the buttons say how flat', async ({ page }) => {
      await visit(page, 'ukuran')
      await expect(size(page)).toHaveText('198 KB')
      const low = await ball(page)
      const choose = (name: string) => {
        const radio = page.getByRole('radio', { name })
        return phone ? radio.tap() : radio.click()
      }
      await choose('1 MB')
      await expect(size(page)).toHaveText('0,98 MB')
      await comesToRest(page, id('ukuran'))
      expect((await ball(page)).y).toBeLessThan(low.y - 40)
      await choose('500 KB')
      await expect(size(page)).toHaveText('486 KB')
      await expect(inside(page, 'ukuran', '[data-kabar]')).toHaveText('2,4 MB jadi 486 KB')

      // Lifted, the file rises again; let go, the ball presses it flat.
      const hand = await (phone ? finger(page) : mouse(page))
      await comesToRest(page, id('ukuran'))
      const { x, y } = await ball(page)
      await hand.down({ x, y })
      await page.waitForTimeout(160)
      for (let i = 1; i <= 8; i++) await hand.move({ x, y: y - (phone ? 15 : 28) * i })
      await expect(size(page)).toHaveText(/^[12],\d MB$/)
      await hand.up()
      await comesToRest(page, id('ukuran'))
      await expect(size(page)).toHaveText('486 KB')
    })

    test('the press: thrown away the file is big again until the ball is back', async ({
      page,
    }) => {
      await visit(page, 'ukuran')
      await fling(page, { x: phone ? -110 : -420, y: -60 })
      await expect(size(page)).toHaveText('2,4 MB')
      await comesToRest(page, id('ukuran'))
      await expect(size(page)).toHaveText('198 KB')
    })

    test('the face: its eyes follow the ball, which comes back', async ({ page }) => {
      await visit(page, 'akhir')
      const eye = inside(page, 'akhir', '[data-mata]').first()
      const look = () =>
        eye.evaluate((element) => new DOMMatrix(getComputedStyle(element).transform).e)
      const rest = await look()
      expect(rest).toBeGreaterThan(2)
      // The ball is over the face for a moment only: every frame counts, not a look now and then. How
      // far it gets before it bounces off the brow is different every time.
      await eye.evaluate((element) => {
        const watch = () => {
          const { e } = new DOMMatrix(getComputedStyle(element).transform)
          if (e < Number(element.dataset.kiri ?? 99)) element.dataset.kiri = String(e)
          requestAnimationFrame(watch)
        }
        watch()
      })
      await fling(page, { x: phone ? -180 : -900, y: phone ? -120 : -600 })
      await expect
        .poll(async () => Number((await eye.getAttribute('data-kiri')) ?? 99))
        .toBeLessThan(rest / 2)
      await comesToRest(page, id('akhir'))
      await expect.poll(look).toBeGreaterThan(2)
    })

    test('one ball on the whole way down and up, never gone and never fading', async ({ page }) => {
      await open(page, { path: '/catatberkas' })
      const watch = () =>
        page.evaluate(() => {
          const seen = { frames: 0, bad: [] as string[] }
          Object.assign(window, { seen, stop: false })
          const look = () => {
            const balls = document.querySelectorAll('#bola')
            const { opacity, display, visibility } = getComputedStyle(balls[0] as Element)
            const box = (balls[0] as Element).getBoundingClientRect()
            seen.frames++
            if (
              balls.length !== 1 ||
              opacity !== '1' ||
              display === 'none' ||
              visibility !== 'visible'
            )
              seen.bad.push(`${balls.length} ${opacity} ${display}`)
            if (box.right < 0 || box.left > innerWidth) seen.bad.push(`beside ${box.left}`)
            if (box.width < 40) seen.bad.push(`small ${box.width}`)
            requestAnimationFrame(look)
          }
          look()
        })
      await watch()
      await scrollTo(page, 99)
      await comesToRest(page, id('akhir'))
      await scrollTo(page, 0)
      await comesToRest(page, id('mula'))
      const seen = await page.evaluate(
        () => (window as unknown as { seen: { frames: number; bad: string[] } }).seen,
      )
      expect(seen.frames).toBeGreaterThan(40)
      expect(seen.bad).toEqual([])
    })
  })
}

test('phone: a quick swipe on the ball scrolls the page', async ({ browser }) => {
  const page = await browser.newPage({ viewport: PHONE, hasTouch: true })
  for (const scene of ['bayangan', 'ukuran']) {
    await visit(page, scene)
    const before = await page.evaluate(() => scrollY)
    const { x, y } = await ball(page)
    await swipe(page, { x, y }, { x, y: y - 160 })
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 60)
  }
  await page.close()
})

test('keyboard: every scene has a name, a value and a result', async ({ page }) => {
  await open(page, { path: '/catatberkas' })
  const control = page.locator('#bola')
  await expect(control).toHaveAccessibleName('Foto semua kertasnya')
  await control.focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => most(page)).toBeLessThan(0.1)

  await visit(page, 'bayangan')
  const divider = page.getByRole('slider', { name: 'Geser batas buat hapus bayangan' })
  await divider.focus()
  await page.keyboard.press('Home')
  await expect(divider).toHaveAttribute('aria-valuetext', '100% bersih')
  await comesToRest(page, id('bayangan'))
  await page.keyboard.press('End')
  await expect(divider).toHaveAttribute('aria-valuetext', '0% bersih')
  await page.keyboard.press('ArrowLeft')
  await expect(divider).toHaveAttribute('aria-valuenow', '95')
  await comesToRest(page, id('bayangan'))
  await page.keyboard.press('Enter')
  await expect(divider).toHaveAttribute('aria-valuetext', '100% bersih')

  await visit(page, 'ukuran')
  const press = page.getByRole('slider', { name: 'Tekan berkas 2,4 MB' })
  await expect(press).toHaveAttribute('aria-valuetext', '198 KB')
  await press.focus()
  await page.keyboard.press('ArrowRight')
  await expect(press).toHaveAttribute('aria-valuetext', '486 KB')
  await expect(page.getByRole('radio', { name: '500 KB' })).toBeChecked()
  await comesToRest(page, id('ukuran'))
  await page.keyboard.press('End')
  await expect(size(page)).toHaveText('0,98 MB')
  // The buttons themselves answer to the arrows too.
  await page.getByRole('radio', { name: '1 MB' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(size(page)).toHaveText('198 KB')

  await visit(page, 'akhir')
  await page.getByRole('button', { name: 'Lempar bola ke mukanya' }).focus()
  await page.keyboard.press('Enter')
  await expect(inside(page, 'akhir', '[data-kabar]')).toHaveText('Kena, dia ngedip')
  await comesToRest(page, id('akhir'))
})

test('nothing moves, so no frame is asked for', async ({ page }) => {
  await page.addInitScript(() => {
    const ask = window.requestAnimationFrame.bind(window)
    Object.assign(window, { asked: 0 })
    window.requestAnimationFrame = (run) => {
      ;(window as unknown as { asked: number }).asked++
      return ask(run)
    }
  })
  const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked)
  for (const scene of ['mula', 'bayangan', 'ukuran', 'akhir']) {
    await visit(page, scene)
    await page.locator('#bola').click()
    // Here the ball flies off at the tap. At rest is only true once it has been away.
    if (scene === 'akhir') {
      await expect(inside(page, scene, '[data-kabar]')).toHaveText('Kena, dia ngedip')
    }
    await comesToRest(page, id(scene))
    await expect
      .poll(async () => {
        const before = await asked()
        await page.waitForTimeout(400)
        return (await asked()) - before
      })
      .toBe(0)
  }
})

test('Back: the next product and back to the same place', async ({ page }) => {
  await visit(page, 'akhir')
  const before = { scroll: await page.evaluate(() => scrollY), ball: await ball(page) }
  await page.locator('.lanjut').click()
  await expect(page).toHaveURL(/\/pairdraw$/)
  await page.goBack()
  await expect(page).toHaveURL(/\/catatberkas$/)
  await comesToRest(page, id('akhir'))
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(before.scroll, 0)
  const after = await ball(page)
  expect(Math.hypot(after.x - before.ball.x, after.y - before.ball.y)).toBeLessThan(3)
})

test('reduced motion: every control answers at once', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: PHONE })
  await page.goto('/catatberkas')
  await expect(page.locator('#bola')).toBeHidden()
  const range = page.getByRole('slider', { name: 'Geser batas buat hapus bayangan' })
  await expect(range).toHaveAttribute('aria-valuetext', '50% bersih')
  await page.getByRole('button', { name: 'Foto semua kertasnya' }).click()
  expect(await most(page)).toBeLessThan(0.1)
  await range.focus()
  await page.keyboard.press('Home')
  await expect(range).toHaveAttribute('aria-valuetext', '100% bersih')
  await page.getByRole('radio', { name: '500 KB' }).check()
  await expect(page.getByText('486 KB')).toBeVisible()
  await expect(page.getByText('198 KB')).toBeHidden()
  await page.close()
})

test('without script the sizes still work, and every word is there', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: PHONE })
  await page.goto('/en/catatberkas')
  await expect(page.getByRole('heading')).toHaveText([
    'ID card to F4, all straight',
    'Shadows gone',
    'Too big? Squash it',
    'Free. No ads, no watermark',
  ])
  await expect(page.getByText('198 KB')).toBeVisible()
  await page.getByRole('radio', { name: '1 MB' }).check()
  await expect(page.getByText('0.98 MB')).toBeVisible()
  await expect(page.locator('.lanjut')).toHaveAttribute('href', '/en/pairdraw')
  await page.close()
})
