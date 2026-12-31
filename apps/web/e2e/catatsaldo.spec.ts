import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { finger, mouse } from './hands'
import { ball, comesToRest, LAPTOP, open, PHONE } from './page'

test.describe.configure({ mode: 'parallel' })

const PATH = '/catatsaldo'
const scene = (page: Page, name: string) => page.locator(`[data-adegan="catatsaldo-${name}"]`)
const told = (page: Page, name: string) => scene(page, name).locator('[data-kabar]')
const carries = (page: Page, icon: string) =>
  expect(page.locator('#bola')).toHaveAttribute('data-isi', icon)

/** Scrolls like a wheel until a scene stands in the middle, and waits for the ball. */
async function reach(page: Page, name: string) {
  await scene(page, name).evaluate(async (section) => {
    const { offsetTop, offsetHeight } = section as HTMLElement
    const last = document.documentElement.scrollHeight - innerHeight
    const goal = Math.min(offsetTop + (offsetHeight - innerHeight) / 2, last)
    while (Math.abs(goal - scrollY) > 1) {
      const left = goal - scrollY
      window.scrollTo(0, scrollY + Math.sign(left) * Math.min(60, Math.abs(left)))
      await new Promise(requestAnimationFrame)
    }
  })
  await comesToRest(page, `catatsaldo-${name}`)
}

const messages = (page: Page) => scene(page, 'sendiri').locator('[data-dari]').allTextContents()

for (const [viewport, hasTouch] of [
  [PHONE, true],
  [LAPTOP, false],
] as const) {
  test.describe(`at ${viewport.width}`, () => {
    test.use({ viewport, hasTouch })

    /** Takes the ball and throws it. */
    async function toss(page: Page, dx: number, dy: number) {
      const hand = await (hasTouch ? finger(page) : mouse(page))
      const from = await ball(page)
      await hand.down(from)
      await page.waitForTimeout(140)
      for (let i = 1; i <= 6; i++) {
        await hand.move({ x: from.x + (dx * i) / 6, y: from.y + (dy * i) / 6 })
        await page.waitForTimeout(16)
      }
      await hand.up()
      await page.waitForTimeout(60)
      const now = await ball(page)
      expect(Math.hypot(now.x - from.x, now.y - from.y)).toBeGreaterThan(30)
    }

    const push = async (page: Page) => {
      const { x, y } = await ball(page)
      await (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y))
    }

    test('from the home page and, out of the pit, back to the jar as it was', async ({ page }) => {
      await page.addInitScript(() => {
        addEventListener('pagereveal', async (event) => {
          const change = (event as PageRevealEvent).viewTransition
          if (!change) return
          await change.ready
          const names = document
            .getAnimations()
            .map(({ effect }) => (effect as KeyframeEffect).pseudoElement ?? '')
          sessionStorage.setItem('ganti', names.join())
        })
      })
      const travelled = () => page.evaluate(() => sessionStorage.getItem('ganti') ?? '')
      const jar = () =>
        page.evaluate(() => {
          const { x, y, width } = (
            document.querySelector('.saldo .toples') as Element
          ).getBoundingClientRect()
          return [scrollY, x, y, width].map(Math.round)
        })

      await open(page)
      await page.locator('#catatsaldo').evaluate((section) => {
        const { offsetTop, offsetHeight } = section as HTMLElement
        window.scrollTo(0, offsetTop + (offsetHeight - innerHeight) * 0.7)
      })
      await comesToRest(page, 'saldo')
      const before = { jar: await jar(), ball: await ball(page) }

      await page.getByRole('link', { name: 'CatatSaldo, lihat halamannya' }).click()
      await expect(page).toHaveURL(/\/catatsaldo$/)
      // The jar goes with all it holds; only the phone of the wide window is on both pages.
      await expect.poll(travelled).toContain('group(benda)')
      expect(await travelled()).toContain('(butiran)')
      expect(await travelled()).toContain(viewport === PHONE ? '(telepon)' : '(toples)')

      await comesToRest(page, 'catatsaldo-mula')
      await reach(page, 'lubang')
      await page.goBack()
      await expect(page).toHaveURL(/:\d+\/$/)
      await comesToRest(page, 'saldo')
      expect(await jar()).toEqual(before.jar)
      const after = await ball(page)
      expect(Math.hypot(after.x - before.ball.x, after.y - before.ball.y)).toBeLessThan(3)
      await expect(page.locator('html')).not.toHaveClass(/jembatan|ke-/)
    })

    test('the first screen: a push goes to the field, a throw comes back', async ({ page }) => {
      await open(page, { path: PATH })
      await comesToRest(page, 'catatsaldo-mula')
      await toss(page, -60, -160)
      await comesToRest(page, 'catatsaldo-mula')
      expect(await page.evaluate(() => scrollY)).toBe(0)

      await push(page)
      await expect(scene(page, 'ketik').locator('input')).toBeInViewport()
      await comesToRest(page, 'catatsaldo-ketik')
      await expect(told(page, 'ketik')).toHaveText('Rp\u00a045.000, Makan, BCA, barusan')
      await carries(page, 'utensils')
    })

    test('the field reads a line while it is typed and logs it', async ({ page }) => {
      await open(page, { path: PATH })
      await reach(page, 'ketik')
      const field = page.getByRole('textbox', { name: 'Ketik transaksi' })
      const send = page.getByRole('button', { name: 'Catat', exact: true })
      const amount = scene(page, 'ketik').locator('.nominal')

      await field.fill('parkir')
      await expect(amount).toHaveCount(0)
      await expect(send).toHaveAttribute('aria-disabled', 'true')
      await send.click({ force: true })
      await expect(told(page, 'ketik')).toHaveText('Tulis nominalnya dulu')
      await expect(scene(page, 'ketik').locator('[data-jumlah]')).toHaveText('Rp\u00a045.000')

      await field.pressSequentially(' 5rb pakai gopay')
      await expect(amount).toHaveText('5rb')
      await expect(send).toHaveAttribute('aria-disabled', 'false')
      await send.click()
      await expect(told(page, 'ketik')).toHaveText('Rp\u00a05.000, Transport, GoPay, barusan')
      await carries(page, 'car')
      await comesToRest(page, 'catatsaldo-ketik')

      await field.fill('gaji 4jt')
      await field.press('Enter')
      await expect(told(page, 'ketik')).toHaveText('+Rp\u00a04.000.000, Masuk, BCA, barusan')
      await carries(page, 'masuk')
      await comesToRest(page, 'catatsaldo-ketik')
    })

    test('the ball types a line of its own, and a throw does not lose it', async ({ page }) => {
      await open(page, { path: PATH })
      await reach(page, 'ketik')
      await push(page)
      await expect(told(page, 'ketik')).toHaveText('Rp\u00a018.000, Transport, BCA, barusan')
      await comesToRest(page, 'catatsaldo-ketik')
      await toss(page, 90, -90)
      await comesToRest(page, 'catatsaldo-ketik')
      await carries(page, 'car')

      const push2 = page.getByRole('button', { name: 'Ketik transaksi lain' })
      await push2.focus()
      await page.keyboard.press('Enter')
      await expect(told(page, 'ketik')).toHaveText('Rp\u00a0100.000, Tagihan, DANA, barusan')
      await comesToRest(page, 'catatsaldo-ketik')
    })

    test('the notifications come one by one, and the next on a push', async ({ page }) => {
      await open(page, { path: PATH })
      const cards = scene(page, 'sendiri').locator('.pesan')
      for (const card of await cards.all()) await expect(card).toHaveCSS('opacity', '0')
      await reach(page, 'sendiri')
      for (const card of await cards.all()) await expect(card).toHaveCSS('opacity', '1')
      expect(await messages(page)).toEqual(['GoPay', 'BCA', 'Bank Mandiri'])
      await expect(told(page, 'sendiri')).toContainText('GoPay: Pembayaran Rp28.000')
      await comesToRest(page, 'catatsaldo-sendiri')
      await carries(page, 'car')

      await push(page)
      await expect(told(page, 'sendiri')).toContainText('DANA: ')
      await expect.poll(() => messages(page)).toEqual(['DANA', 'GoPay', 'BCA'])
      await comesToRest(page, 'catatsaldo-sendiri')

      await page.getByRole('button', { name: 'Masukin notifikasi berikutnya' }).focus()
      await page.keyboard.press('Space')
      await expect(told(page, 'sendiri')).toContainText('BRImo: ')
      await expect.poll(() => messages(page)).toEqual(['BRImo', 'DANA', 'GoPay'])
      await comesToRest(page, 'catatsaldo-sendiri')

      await toss(page, -90, -60)
      await comesToRest(page, 'catatsaldo-sendiri')
      expect(await messages(page)).toEqual(['BRImo', 'DANA', 'GoPay'])
    })

    test('the pit takes every transaction of the visit and can be stirred', async ({ page }) => {
      await open(page, { path: PATH })
      const drawn = scene(page, 'lubang').locator('.butir:not([data-butir])')
      await reach(page, 'ketik')
      await reach(page, 'sendiri')
      await comesToRest(page, 'catatsaldo-sendiri')
      await expect(told(page, 'sendiri')).toContainText('GoPay')
      await reach(page, 'lubang')
      await expect(drawn).toHaveCount(3, { timeout: 6000 })

      const add = page.getByRole('button', { name: 'Jatuhin transaksi baru ke tumpukan' })
      const box = await add.boundingBox()
      const at = { x: viewport.width * 0.3, y: (box?.y ?? 0) + (box?.height ?? 0) * 0.7 }
      await (hasTouch ? page.touchscreen.tap(at.x, at.y) : page.mouse.click(at.x, at.y))
      await expect(told(page, 'lubang')).toHaveText('Rp\u00a022.000 masuk ke tumpukan')
      await add.focus()
      await page.keyboard.press('Enter')
      await expect(told(page, 'lubang')).toHaveText('Rp\u00a0100.000 masuk ke tumpukan')
      await expect(drawn).toHaveCount(5)

      await comesToRest(page, 'catatsaldo-lubang')
      await toss(page, 60, -200)
      await comesToRest(page, 'catatsaldo-lubang')
      const { x, y, r } = await ball(page)
      expect(x).toBeGreaterThanOrEqual(r - 1)
      expect(x).toBeLessThanOrEqual(viewport.width - r + 1)
      expect(y).toBeLessThanOrEqual(viewport.height - r + 1)
    })
  })
}

test('at the end nothing asks for frames any more', async ({ page }) => {
  await open(page, { path: PATH })
  await reach(page, 'ketik')
  await reach(page, 'sendiri')
  await reach(page, 'lubang')
  // The pile falls differently every time and lies still after 3 to 9 seconds. From then on a whole
  // second goes by without a frame; a loop that never ends never has such a second.
  const quiet = await page.evaluate(async () => {
    let asked = 0
    const real = window.requestAnimationFrame
    window.requestAnimationFrame = (run) => {
      asked++
      return real(run)
    }
    const end = performance.now() + 15_000
    let before = -1
    while (performance.now() < end && before !== asked) {
      before = asked
      await new Promise((done) => setTimeout(done, 1000))
    }
    window.requestAnimationFrame = real
    return before === asked
  })
  expect(quiet).toBe(true)
})

test('back up the page the story is told again, without a second ball', async ({ page }) => {
  await open(page, { path: PATH })
  await reach(page, 'ketik')
  await page.evaluate(() => window.scrollTo(0, 0))
  await comesToRest(page, 'catatsaldo-mula')
  await expect(page.locator('#bola')).toHaveCount(1)
  await reach(page, 'ketik')
  await carries(page, 'utensils')
  await expect(scene(page, 'ketik').locator('[data-hasil]')).toHaveCSS('opacity', '1')
})

test('without motion the controls still answer', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: PHONE })
  await page.goto('/en/catatsaldo')
  await page.getByRole('button', { name: 'Down to the chat field' }).click()
  await expect(scene(page, 'ketik').locator('input')).toBeInViewport()

  await page.getByRole('button', { name: 'Type another transaction' }).press('Enter')
  await expect(told(page, 'ketik')).toHaveText('Rp\u00a018.000, Transport, BCA, just now')
  const field = page.getByRole('textbox', { name: 'Type a transaction' })
  await field.fill('coffee 25k cash')
  await field.press('Enter')
  await expect(told(page, 'ketik')).toHaveText('Rp\u00a025.000, Food, Cash, just now')

  await page.getByRole('button', { name: 'Let the next notification in' }).click()
  await expect(told(page, 'sendiri')).toHaveText('DANA: Paid Rp22.000 to Kopi Senja')
  expect(await messages(page)).toEqual(['DANA', 'GoPay', 'BCA'])

  await page.getByRole('button', { name: 'Drop one more' }).press('Space')
  await expect(told(page, 'lubang')).toHaveText('Rp\u00a022.000 dropped in')
  await page.close()
})
