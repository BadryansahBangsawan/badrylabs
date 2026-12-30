/** Scenes 3 to 6: the ball is used, and what it does is checked, by hand, by finger and by keys. */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { finger, mouse } from './hands'
import { ball, comesToRest, LAPTOP, open, PHONE } from './page'

/** Where the ball rests in each scene, in screens after its start. */
const REST = { saldo: 0.6, berkas: 0.45, pairdraw: 0.65, awet: 0.65 }

/** Rolls into a scene from just before it, as a visitor would. */
async function enter(page: Page, scene: keyof typeof REST) {
  await page.evaluate(
    async ([id, at]) => {
      const section = document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
      const goal = section.offsetTop + (at as number) * innerHeight
      window.scrollTo(0, goal - innerHeight)
      while (goal - scrollY > 1) {
        await new Promise(requestAnimationFrame)
        window.scrollTo(0, Math.min(scrollY + 50, goal))
      }
    },
    [scene, REST[scene]] as const,
  )
  await comesToRest(page, scene)
}

const spent = async (page: Page) =>
  Number((await page.locator('.saldo [data-keluar]').first().textContent())?.replaceAll('.', ''))
const curve = (page: Page) => page.locator('.pairdraw [data-kurva]').getAttribute('d')
const limit = (page: Page) => page.locator('.awet [data-angka="atas"]')
const pdf = (page: Page) => page.locator('.berkas [data-pdf]')
const slider = (page: Page) => page.locator('#bola')

/** Animation frames asked for in half a second. */
const frames = (page: Page) =>
  page.evaluate(async () => {
    const ask = window.requestAnimationFrame
    let asked = 0
    window.requestAnimationFrame = (run) => {
      asked++
      return ask(run)
    }
    await new Promise((done) => setTimeout(done, 500))
    window.requestAnimationFrame = ask
    return asked
  })
const becomesStill = (page: Page) => expect.poll(() => frames(page), { timeout: 9000 }).toBe(0)

for (const [name, viewport, hand] of [
  ['mouse, 1440', LAPTOP, mouse],
  ['finger, 390', PHONE, finger],
] as const) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: hand === finger })

    test('the jar: the ball counts while it is in it, and a tap adds a transaction', async ({
      page,
    }) => {
      await open(page)
      await enter(page, 'saldo')
      await expect.poll(() => spent(page)).toBe(3_760_000)

      const from = await ball(page)
      const pointer = await hand(page)
      await pointer.down(from)
      const mouth = await page
        .locator('.saldo [data-toples]')
        .evaluate((jar) => jar.getBoundingClientRect().top)
      // Sideways first: a finger that starts along the page scrolls it.
      for (let i = 1; i <= 10; i++) {
        await pointer.move({ x: from.x - i * 8, y: from.y - Math.max(i - 3, 0) * 4 })
      }
      for (let i = 1; i <= 10; i++) {
        const y = from.y - 28 + ((mouth - 2 * from.r - from.y + 28) * i) / 10
        await pointer.move({ x: from.x - 80, y })
      }
      await expect.poll(() => spent(page)).toBe(3_575_000)
      await pointer.up()
      await expect.poll(() => spent(page), { timeout: 6000 }).toBe(3_760_000)

      const jar = page.locator('.saldo [data-tambah]')
      const at = { x: viewport.width * 0.3, y: 70 }
      if (hand === finger) await jar.tap({ position: at })
      else await jar.click({ position: at })
      await expect(page.locator('.saldo [data-baru] use')).toHaveAttribute('href', '#i-coffee')
      await expect.poll(() => spent(page)).toBe(3_788_000)
      await expect(page.locator('.saldo [data-kabar]')).toHaveText('Rp 3.788.000')
      await becomesStill(page)
    })

    test('the shutter: pressed twice it gives the PDF twice, held it searches', async ({
      page,
    }) => {
      await open(page)
      await enter(page, 'berkas')
      const pointer = await hand(page)
      await page.waitForTimeout(2400)
      for (let i = 0; i < 2; i++) {
        const at = await ball(page)
        await pointer.down(at)
        await pointer.up()
        await expect(pdf(page)).toBeHidden()
        await expect(pdf(page)).toBeVisible()
        await expect(page.locator('.berkas [data-kabar]')).toContainText('Surat keterangan.pdf')
      }

      await pointer.down(await ball(page))
      const corners = () =>
        page.locator('.berkas [data-tepi]').evaluate((frame) => getComputedStyle(frame).transform)
      await expect(pdf(page)).toBeHidden()
      const before = await corners()
      await expect.poll(corners).not.toBe(before)
      await pointer.up()
      await expect(pdf(page)).toBeVisible()
      await comesToRest(page, 'berkas')
      await becomesStill(page)
    })

    test('the curve: it bends with the ball and springs back', async ({ page }) => {
      await open(page)
      await enter(page, 'pairdraw')
      const drawn = 'M108.0 408.0C108.0 248.9 236.9 120.0 396.0 120.0'
      expect(await curve(page)).toBe(drawn)
      await expect(page.locator('.bola-badan')).toHaveCSS('background-color', 'rgb(255, 255, 255)')

      const from = await ball(page)
      const pointer = await hand(page)
      await pointer.down(from)
      for (let i = 1; i <= 8; i++) await pointer.move({ x: from.x - i * 9, y: from.y + i * 6 })
      await expect(page.locator('.pairdraw [data-handel]')).toHaveCSS('opacity', '1')
      await expect(page.locator('.pairdraw [data-xy]')).not.toHaveText('492, 120')
      expect(await curve(page)).not.toBe(drawn)
      await pointer.up()
      await expect.poll(() => curve(page)).toBe(drawn)
      await comesToRest(page, 'pairdraw')
      await expect(page.locator('.pairdraw [data-handel]')).toHaveCSS('opacity', '0')
      await becomesStill(page)
    })

    test('the cord: water and number follow it in steps of five', async ({ page }) => {
      await open(page)
      await enter(page, 'awet')
      await expect(limit(page)).toHaveText('80')
      const from = await ball(page)
      const water = () =>
        page.locator('.awet [data-air]').evaluate((box) => box.getBoundingClientRect().top)
      // The water comes to rest after the ball.
      await becomesStill(page)
      const before = await water()

      const percent = (viewport === LAPTOP ? 6.3 : 4) * (from.r / (viewport === LAPTOP ? 64 : 36))
      const pointer = await hand(page)
      await pointer.down(from)
      for (let i = 1; i <= 8; i++) {
        await pointer.move({ x: from.x, y: from.y + (percent * 15 * i) / 8 })
      }
      await expect(limit(page)).toHaveText('65')
      await expect.poll(async () => (await water()) - before).toBeGreaterThan(percent * 14)
      // A little too high: it gives way, and floats back to 100.
      for (let i = 1; i <= 8; i++) {
        await pointer.move({ x: from.x, y: from.y + percent * (15 - (44 * i) / 8) })
      }
      await expect(limit(page)).toHaveText('100')
      await expect.poll(async () => from.y - (await ball(page)).y).toBeGreaterThan(percent * 22)
      await pointer.up()
      await expect(slider(page)).toHaveAttribute('aria-valuenow', '100')
      await comesToRest(page, 'awet')
      await expect.poll(async () => from.y - (await ball(page)).y).toBeCloseTo(percent * 20, 0)
      await expect(page.locator('.awet [data-angka="bawah"]')).toHaveText('100')
      await becomesStill(page)
    })
  })
}

test('stirring never pushes the ball out of the window', async ({ page }) => {
  await page.setViewportSize(PHONE)
  await open(page)
  await enter(page, 'saldo')
  // Its first visit frees the pile.
  await page.locator('.saldo [data-tambah]').click({ position: { x: 100, y: 70 } })
  await expect.poll(() => spent(page)).toBe(3_788_000)
  const { x, y, r } = await ball(page)
  const sweep = async (from: number, to: number, height: number) => {
    for (let i = 0; i <= 22; i++) {
      await page.mouse.move(from + ((to - from) * i) / 22, height)
      await page.waitForTimeout(16)
    }
  }
  for (let i = 0; i < 4; i++) {
    await sweep(x - 78, x + 58, y + 30)
    await sweep(x + 58, x - 98, y + 50)
  }
  await sweep(x - 78, PHONE.width, y + 30)
  await becomesStill(page)
  const end = await ball(page)
  expect(end.x).toBeGreaterThan(r * 0.95)
  expect(end.x).toBeLessThan(PHONE.width - r * 0.95)
  expect(await spent(page)).toBe(3_788_000)
})

test.describe('tilting the phone', () => {
  test.use({
    viewport: PHONE,
    hasTouch: true,
    permissions: ['accelerometer', 'gyroscope'],
  })
  test('the jar leans only after a tap on the button, which needs a sensor', async ({ page }) => {
    await open(page)
    await enter(page, 'saldo')
    const button = page.locator('.saldo [data-miring]')
    const lean = (beta: number | null, gamma: number | null) =>
      page.evaluate(
        (angles) => {
          dispatchEvent(new DeviceOrientationEvent('deviceorientation', angles))
        },
        { beta, gamma },
      )
    /** Middle of all balls across the window. */
    const middle = () =>
      page.locator('.saldo [data-isi]').evaluateAll((balls) => {
        const boxes = balls.map((ball) => ball.getBoundingClientRect()).filter((box) => box.width)
        return boxes.reduce((sum, { x, width }) => sum + x + width / 2, 0) / boxes.length
      })
    await expect(button).toBeHidden()
    await lean(60, 0)
    await expect(button).toBeVisible()
    const rest = await middle()
    await lean(20, 70)
    await page.waitForTimeout(400)
    expect(await middle()).toBeCloseTo(rest, 0)

    await button.tap()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await lean(20, 70)
    await expect.poll(middle).toBeGreaterThan(rest + 8)
    await lean(20, -70)
    await expect.poll(middle).toBeLessThan(rest - 8)
    await button.tap()
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await becomesStill(page)
  })
})

test.describe('a finger on the ball that moves along the page', () => {
  test.use({ viewport: PHONE, hasTouch: true })
  for (const scene of ['saldo', 'berkas', 'pairdraw', 'awet'] as const) {
    test(`scrolls it in ${scene}`, async ({ page }) => {
      await open(page)
      await enter(page, scene)
      const from = await ball(page)
      const before = await page.evaluate(() => scrollY)
      const pointer = await finger(page)
      await pointer.down(from)
      for (let i = 1; i <= 20; i++) {
        await pointer.move({ x: from.x, y: from.y - i * 16 })
        await page.waitForTimeout(16)
      }
      await pointer.up()
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 60)
    })
  }
})

test('the jar comes alive when a busy page hears of it late', async ({ page }) => {
  // A page with much to do is told "out of view" and "in view" in one go.
  await page.addInitScript(() => {
    const Plain = window.IntersectionObserver
    window.IntersectionObserver = class extends Plain {
      constructor(tell: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        const kept: IntersectionObserverEntry[] = []
        super((entries, observer) => {
          kept.push(...entries)
          if (kept.some(({ isIntersecting }) => isIntersecting)) tell(kept.splice(0), observer)
        }, options)
      }
    }
  })
  await page.setViewportSize(LAPTOP)
  await open(page)
  await enter(page, 'saldo')
  await comesToRest(page, 'saldo')
  await page.getByRole('button', { name: 'Jatuhin transaksi baru ke toples' }).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => spent(page)).toBe(3_788_000)
})

for (const viewport of [LAPTOP, PHONE]) {
  test(`every control answers to the keyboard at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await open(page)

    await enter(page, 'saldo')
    await page.getByRole('button', { name: 'Lempar bola dari toples' }).focus()
    const low = await ball(page)
    await page.keyboard.press('Enter')
    await expect.poll(async () => low.y - (await ball(page)).y).toBeGreaterThan(low.r)
    // Pushed again before it lies still, it flies again.
    await page.waitForTimeout(1500)
    await page.keyboard.press('Enter')
    await expect.poll(async () => low.y - (await ball(page)).y).toBeGreaterThan(low.r * 3)
    await comesToRest(page, 'saldo')
    await page.getByRole('button', { name: 'Jatuhin transaksi baru ke toples' }).focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => spent(page)).toBe(3_788_000)

    await enter(page, 'berkas')
    await page.getByRole('button', { name: 'Foto surat ini' }).focus()
    await page.waitForTimeout(2400)
    await page.keyboard.press('Enter')
    await expect(pdf(page)).toBeHidden()
    await expect(pdf(page)).toBeVisible()

    await enter(page, 'pairdraw')
    const end = page.getByRole('slider', { name: 'Tarik ujung kurva' })
    await end.focus()
    const drawn = await curve(page)
    await page.keyboard.press('ArrowUp')
    await expect(end).toHaveAttribute('aria-valuetext', 'x 485, y 153')
    await expect.poll(() => curve(page)).not.toBe(drawn)
    await page.keyboard.press('End')
    await expect(end).toHaveAttribute('aria-valuenow', '100')
    await page.keyboard.press('Home')
    await expect.poll(() => curve(page)).toBe(drawn)

    await enter(page, 'awet')
    const cord = page.getByRole('slider', { name: 'Tarik batas ngecas' })
    await cord.focus()
    for (const [key, value] of [
      ['ArrowUp', '85'],
      ['ArrowRight', '90'],
      ['ArrowDown', '85'],
      ['ArrowLeft', '80'],
      ['Home', '50'],
      ['End', '100'],
      ['ArrowUp', '100'],
    ] as const) {
      await page.keyboard.press(key)
      await expect(cord).toHaveAttribute('aria-valuenow', value)
      await expect(cord).toHaveAttribute('aria-valuetext', `${value}%`)
      await expect(limit(page)).toHaveText(value)
    }
    await comesToRest(page, 'awet')
    await expect(cord).toHaveCSS('outline-style', 'solid')
  })

  test(`with reduced motion each control shows its end state at ${viewport.width}`, async ({
    browser,
  }) => {
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport })
    await page.goto('/')
    const ready = page.waitForResponse(/tenang/)
    await page.locator('.saldo').scrollIntoViewIfNeeded()
    await ready
    await page.waitForTimeout(100)
    await page.locator('.saldo [data-tambah]').click({ position: { x: 100, y: 60 } })
    await expect.poll(() => spent(page)).toBe(3_788_000)

    await page.locator('.berkas [data-rana]').click()
    await expect(pdf(page)).toBeVisible()

    const end = page.getByRole('slider', { name: 'Tarik ujung kurva' })
    const drawn = await curve(page)
    await end.focus()
    await page.keyboard.press('End')
    expect(await curve(page)).not.toBe(drawn)
    await page.keyboard.press('Home')
    const from = await end.boundingBox()
    const [x, y] = [(from?.x ?? 0) + 40, (from?.y ?? 0) + 40]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 50, y + 40)
    expect(await curve(page)).not.toBe(drawn)
    await page.mouse.up()
    expect(await curve(page)).toBe('M108.0 408.0C108.0 248.9 236.9 120.0 396.0 120.0')

    await page.getByRole('slider', { name: 'Tarik batas ngecas' }).focus()
    await page.keyboard.press('ArrowUp')
    await expect(limit(page)).toHaveText('85')
    expect(await frames(page)).toBe(0)
    await expect(page.locator('#bola')).toBeHidden()
    await page.close()
  })
}

/** The owner can put the products in any order and hide any of them. */
for (const order of [
  ['awet', 'pairdraw', 'berkas', 'saldo', 'kerja'],
  ['pairdraw', 'saldo'],
  ['berkas', 'awet', 'saldo'],
]) {
  test(`one journey in the order ${order.join(', ')}`, async ({ page }) => {
    await page.route('/', async (route) => {
      const response = await route.fetch()
      const html = await response.text()
      const all = [...html.matchAll(/<section class="adegan (\w+)".*?<\/section>/gs)]
      const products = ['kerja', 'saldo', 'berkas', 'pairdraw', 'awet']
      const mine = all.filter(([, id]) => products.includes(id as string))
      const first = mine[0]?.index ?? 0
      const last = mine.at(-1)
      const end = (last?.index ?? 0) + (last?.[0].length ?? 0)
      const sorted = order.map((id) => mine.find(([, name]) => name === id)?.[0]).join('')
      expect(mine).toHaveLength(5)
      await route.fulfill({ response, body: html.slice(0, first) + sorted + html.slice(end) })
    })
    await open(page)
    await page.evaluate(() => {
      const element = document.querySelector('#bola') as Element
      let before: DOMRect | undefined
      const seen = { most: 0, outside: 0 }
      const watch = () => {
        const box = element.getBoundingClientRect()
        if (before) {
          seen.most = Math.max(seen.most, Math.hypot(box.x - before.x, box.y - before.y))
        }
        if (box.bottom < 4 || box.top > innerHeight - 4) seen.outside++
        before = box
        document.body.dataset.seen = JSON.stringify(seen)
        requestAnimationFrame(watch)
      }
      watch()
    })
    const roll = (scene: string, at: number) =>
      page.evaluate(
        async ([id, share]) => {
          const section = document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
          const goal = section.offsetTop + (section.offsetHeight - innerHeight) * (share as number)
          while (Math.abs(goal - scrollY) > 1) {
            const left = goal - scrollY
            window.scrollTo(0, scrollY + Math.sign(left) * Math.min(28, Math.abs(left)))
            await new Promise(requestAnimationFrame)
          }
        },
        [scene, at] as const,
      )
    const last = order.at(-1) as string
    for (const scene of [...order, ...[...order].reverse()]) {
      await roll(scene, 0.85)
      await comesToRest(page, scene)
      await expect(page.locator('.bola-badan')).toHaveCSS(
        'background-color',
        scene === 'pairdraw' ? 'rgb(255, 255, 255)' : 'rgb(255, 90, 31)',
      )
      if (scene === last) await page.waitForTimeout(200)
    }
    const seen = JSON.parse(await page.evaluate(() => document.body.dataset.seen ?? '{}'))
    expect(seen.outside).toBe(0)
    expect(seen.most).toBeLessThan(220)
  })
}
