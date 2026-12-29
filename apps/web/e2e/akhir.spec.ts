/** Scenes 7 to 10 and the pages around the ball: take it, use it, and look at what it causes. */
import type { Page } from '@playwright/test'
import { kurva, titik } from '../src/scenes/garis-kurva'
import { expect, test } from './fixtures'
import { finger, type Hand, mouse, swipe } from './hands'
import { away, ball, comesToRest, LAPTOP, open, PHONE } from './page'
import { stubTurnstile } from './turnstile-stub'

type Step = { x: number; y: number }

/** Brings a scene into the window at the moment its ball rests, and waits for the ball. */
async function visit(page: Page, scene: string) {
  await page.evaluate((id) => {
    const section = document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
    window.scrollTo(0, section.offsetTop + (section.offsetHeight - innerHeight) * 0.7)
  }, scene)
  await comesToRest(page, scene)
}

/** Moves like a hand: in steps, a frame or so apart. */
async function pull(page: Page, hand: Hand, from: Step, to: Step, steps = 12) {
  for (let i = 1; i <= steps; i++) {
    const part = i / steps
    await hand.move({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part })
    await page.waitForTimeout(12)
  }
}

const slider = (page: Page) => page.locator('#bola[role="slider"]')
const chosen = (page: Page) => page.locator('.lain input:checked')
const middle = (page: Page, selector: string): Promise<Step> =>
  page.locator(selector).evaluate((element) => {
    const box = element.getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })

/** How far the most tilted letter or digit stands from upright, in degrees. */
const tilt = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((list) =>
    Math.max(
      ...list.map((element) => {
        const { a, b } = new DOMMatrix(getComputedStyle(element).transform)
        return Math.abs((Math.atan2(b, a) * 180) / Math.PI)
      }),
    ),
  )

for (const [name, viewport, hand] of [
  ['mouse, 1440', LAPTOP, mouse],
  ['finger, 390', PHONE, finger],
] as const) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch: hand === finger })
    const wide = viewport === LAPTOP

    test('lain: a tapped row gets the ball, a pulled ball takes the nearest row', async ({
      page,
    }) => {
      await open(page)
      await visit(page, 'lain')
      await expect(chosen(page)).toHaveValue('MonitorSuhu')
      const row = await middle(page, '.lain [data-baris="BoldByte"] .nama')
      if (wide) await page.mouse.move(row.x, row.y, { steps: 4 })
      else await page.touchscreen.tap(row.x, row.y)
      await expect(chosen(page)).toHaveValue('BoldByte')
      await comesToRest(page, 'lain')
      await expect(slider(page)).toHaveAttribute('aria-valuetext', 'BoldByte')
      if (wide) await page.mouse.move(700, 880)

      const from = await ball(page)
      const to = { x: from.x + 6, y: (await middle(page, '.lain [data-baris="Peti"] .nama')).y }
      const by = await hand(page)
      await by.down(from)
      await page.waitForTimeout(160)
      await pull(page, by, from, to)
      await page.waitForTimeout(150)
      await by.up()
      await expect(chosen(page)).toHaveValue('Peti')
      await comesToRest(page, 'lain')
    })

    test('garis: dragged along the line it reads the day, then goes back to today', async ({
      page,
    }) => {
      await open(page)
      await visit(page, 'garis')
      const total = await page.locator('.garis [data-jumlah]').getAttribute('data-jumlah')
      await expect(page.locator('.garis [data-jumlah]')).toHaveText(total ?? '')
      const label = page.locator('.garis [data-baca]')
      await expect(label).toBeHidden()

      const from = await ball(page)
      const to = { x: viewport.width * 0.4, y: from.y }
      const by = await hand(page)
      await by.down(from)
      await pull(page, by, from, to, 20)
      await expect(label).toBeVisible()
      await expect.poll(async () => Math.abs((await ball(page)).x - to.x)).toBeLessThan(3)

      const day = await page.locator('.garis [data-grafik]').evaluate((chart, x) => {
        const { nilai = '', mulai = '' } = (chart as HTMLElement).dataset
        const values = nilai.split(' ')
        const box = chart.getBoundingClientRect()
        const at = Math.round(((x - box.x) / box.width) * (values.length - 1))
        const date = new Date(Date.parse(mulai) + at * 86_400_000)
        const text = date.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'long',
          timeZone: 'UTC',
        })
        return `${text} · ${values[at]} perubahan`
      }, to.x)
      await expect(label).toHaveText(day)
      await by.up()
      await comesToRest(page, 'garis')
      await expect(label).toBeHidden()
    })

    test('sakelar: pulled to the end it floods, further out the track stretches', async ({
      page,
    }) => {
      await open(page)
      await visit(page, 'sakelar')
      const from = await ball(page)
      const last = await middle(page, '.ke-3 .titik')
      const beyond = { x: last.x + (last.x - from.x) * 0.3, y: last.y + (last.y - from.y) * 0.3 }
      const track = page.locator('.sakelar [data-alas]')
      const length = () =>
        track.evaluate((element, across) => {
          const box = element.getBoundingClientRect()
          return across ? box.width : box.height
        }, wide)
      const before = await length()

      const by = await hand(page)
      await by.down(from)
      await page.waitForTimeout(160)
      await pull(page, by, from, last, 20)
      await expect(slider(page)).toHaveAttribute('aria-valuenow', '2')
      await expect(page.locator('.ke-3 input')).toBeChecked()
      await pull(page, by, last, beyond, 10)
      await expect.poll(length).toBeGreaterThan(before + 8)
      await by.up()
      await comesToRest(page, 'sakelar')
      await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Jalan')
      await expect.poll(length).toBeCloseTo(before, 0)
      const radius = () =>
        page
          .locator('.sakelar [data-banjir]')
          .evaluate((flood) => Number.parseFloat(getComputedStyle(flood).clipPath.slice(7)))
      await expect.poll(radius).toBeGreaterThan(before)
    })

    test('tutup: flicked out the letters fall, with the dot they stand again', async ({ page }) => {
      await open(page)
      await visit(page, 'tutup')
      const whole = page.locator('.bar [data-utuh]')
      await expect(whole).toHaveCSS('opacity', '1')
      const letters = '.tutup [data-huruf]'
      await expect.poll(() => tilt(page, letters)).toBeLessThan(0.5)

      const from = await ball(page)
      const by = await hand(page)
      await by.down(from)
      await page.waitForTimeout(160)
      await pull(page, by, from, { x: from.x + 30, y: from.y - 130 }, 6)
      await by.up()
      await expect.poll(() => tilt(page, letters)).toBeGreaterThan(4)
      await comesToRest(page, 'tutup')
      await expect.poll(() => tilt(page, letters)).toBeLessThan(0.5)
      await expect(whole).toHaveCSS('opacity', '1')
    })

    test('404: the fours lean over to the thrown zero, then it is back', async ({ page }) => {
      await open(page, { path: '/tidak-ada' })
      await comesToRest(page, 'hilang')
      const from = await ball(page)
      const by = await hand(page)
      await by.down(from)
      await page.waitForTimeout(160)
      await pull(page, by, from, { x: from.x + 40, y: from.y - 120 }, 6)
      await by.up()
      await expect.poll(() => tilt(page, '.lost-digits > span')).toBeGreaterThan(5)
      await comesToRest(page, 'hilang')
      await expect.poll(() => tilt(page, '.lost-digits > span')).toBeLessThan(0.5)
    })

    test('by keyboard every scene gives the same results', async ({ page }) => {
      await open(page)
      await visit(page, 'lain')
      await page.locator('#bola').focus()
      await page.keyboard.press('End')
      await expect(chosen(page)).toHaveValue('Tamplateku')
      await expect(slider(page)).toHaveAttribute('aria-valuenow', '5')
      await page.keyboard.press('Home')
      await page.keyboard.press('ArrowDown')
      await expect(slider(page)).toHaveAttribute('aria-valuenow', '1')
      await expect(chosen(page)).toHaveValue('Peti')
      await comesToRest(page, 'lain')
      await expect(page.locator('#bola')).toHaveCSS('outline-style', 'solid')

      await visit(page, 'garis')
      const days = Number(await slider(page).getAttribute('aria-valuemax'))
      await page.keyboard.press('ArrowLeft')
      await expect(slider(page)).toHaveAttribute('aria-valuenow', String(days - 1))
      const label = page.locator('.garis [data-baca]')
      await expect(label).toBeVisible()
      await expect(label).toHaveText((await slider(page).getAttribute('aria-valuetext')) ?? '')
      await page.keyboard.press('Home')
      await expect(slider(page)).toHaveAttribute('aria-valuenow', '0')
      await expect.poll(async () => (await ball(page)).x).toBeLessThan(viewport.width * 0.1)
      await page.keyboard.press('End')
      await comesToRest(page, 'garis')

      await visit(page, 'sakelar')
      await page.keyboard.press('ArrowRight')
      await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Jalan')
      await expect(page.getByRole('heading', { name: 'Beres', exact: true })).toBeVisible()
      await comesToRest(page, 'sakelar')
      await page.keyboard.press('Home')
      await expect(slider(page)).toHaveAttribute('aria-valuetext', 'Cerita')
      await comesToRest(page, 'sakelar')

      await visit(page, 'tutup')
      await page.keyboard.press('Enter')
      await expect.poll(() => tilt(page, '.tutup [data-huruf]')).toBeGreaterThan(4)
      await comesToRest(page, 'tutup')
    })

    test('ngobrol opens out of the ball and closes to where it was', async ({ page }) => {
      await page.addInitScript(() => {
        // Written down by the page itself: the classes are gone when the change is over.
        addEventListener('pagereveal', () =>
          // The page puts them on in a listener of its own, after this one.
          setTimeout(() => {
            const { classList } = document.documentElement
            const way = ['tumbuh', 'susut'].find((name) => classList.contains(name))
            if (way)
              sessionStorage.setItem('jalan', `${sessionStorage.getItem('jalan') ?? ''} ${way}`)
          }),
        )
      })
      await open(page)
      await visit(page, 'garis')
      const before = [await page.evaluate(() => scrollY), await ball(page)] as const
      await page.locator('.bar-ngobrol').click()
      await expect(page).toHaveURL('/ngobrol')
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await page.locator('.talk-close').click()
      await expect(page).toHaveURL(/:\d+\/$/)
      await comesToRest(page, 'garis')
      expect(await page.evaluate(() => scrollY)).toBeCloseTo(before[0], -1)
      expect(Math.hypot((await ball(page)).x - before[1].x)).toBeLessThan(3)
      expect(await page.evaluate(() => sessionStorage.getItem('jalan'))).toBe(' tumbuh susut')
      await expect(page.locator('html')).not.toHaveClass(/tumbuh|susut/)
    })
  })
}

test.describe('a finger that moves along the page', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true })
  test('scrolls it, also when it starts on the ball', async ({ page }) => {
    await open(page)
    for (const scene of ['lain', 'garis', 'sakelar', 'tutup']) {
      await visit(page, scene)
      const start = await page.evaluate(() => scrollY)
      const from = await ball(page)
      // Down the page brings the scene before it back, also at the end of the page.
      await swipe(page, from, { x: from.x, y: from.y + 160 })
      await expect.poll(() => page.evaluate(() => scrollY), scene).toBeLessThan(start - 60)
    }
  })
})

test('the clock of Serui is right as soon as the script runs', async ({ page }) => {
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace(/(<time[^>]*>)[^<]*/, '$100.00')
    await route.fulfill({ response, body })
  })
  await page.goto('/')
  const clock = page.locator('.tutup [data-jam]')
  const now = () =>
    new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Jayapura',
    }).format(new Date())
  await expect.poll(async () => (await clock.textContent()) === now(), { timeout: 1000 }).toBe(true)
})

/** The page with other numbers on the line. */
async function days(page: Page, values: number[]) {
  const list = values.map((value) => ({ date: '', value }))
  const line = kurva(titik(list))
  const today = titik(list).at(-1)?.y
  await page.route('**/', async (route) => {
    const response = await route.fetch()
    const body = (await response.text())
      .replace(/data-nilai="[^"]*"/, `data-nilai="${values.join(' ')}"`)
      .replace(/(<path class="bawah-garis" d=")[^"]*/, `$1${line}V900H0Z`)
      .replace(/(<path class="tinta" d=")[^"]*/, `$1${line}`)
      .replace(/(class="kini" style="--y:)[^"%]*/, `$1${today}`)
    await route.fulfill({ response, body })
  })
}

for (const [name, values] of [
  ['nothing on all days', Array(30).fill(0)],
  ['a single high day', Array.from({ length: 30 }, (_, i) => (i === 12 ? 40 : 0))],
  ['the highest day today', Array.from({ length: 30 }, (_, i) => i)],
] as const) {
  test(`garis: ${name} still draws, counts and rests on today`, async ({ page }) => {
    await days(page, [...values])
    await open(page)
    await visit(page, 'garis')
    const sum = values.reduce((all, value) => all + value, 0)
    await expect(page.locator('.garis [data-jumlah]')).toHaveText(String(sum))
    await expect(page.locator('.garis [data-hari]')).toBeVisible()
    await page.locator('#bola').focus()
    await page.keyboard.press('ArrowLeft')
    await expect(page.locator('.garis [data-baca]')).toContainText(`· ${values[28]} perubahan`)
  })
}

/** Scrolls up out of a scene; how far the ball got outside the window, below 0 if it never did. */
const wayUp = (page: Page, scene: string) =>
  page.evaluate(async (id) => {
    const element = document.querySelector('#bola') as Element
    const from = scrollY
    const top = (document.querySelector(`[data-adegan="${id}"]`) as HTMLElement).offsetTop
    const to = top - innerHeight
    const start = performance.now()
    let worst = Number.NEGATIVE_INFINITY
    for (let part = 0; part < 1; ) {
      const now = await new Promise(requestAnimationFrame)
      part = Math.min(Math.max((now - start) / 1300, 0), 1)
      window.scrollTo(0, from + (to - from) * part)
      const box = element.getBoundingClientRect()
      worst = Math.max(worst, box.top - innerHeight, -box.bottom)
    }
    return worst
  }, scene)

for (const viewport of [PHONE, LAPTOP]) {
  test(`scrolling up the ball stays in the window at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await open(page)
    for (const scene of ['tutup', 'sakelar', 'garis']) {
      await visit(page, scene)
      if (scene === 'sakelar') {
        // From the far end the arc back to the line is the highest.
        await page.locator('#bola').focus()
        await page.keyboard.press('End')
        await comesToRest(page, scene)
      }
      expect(await wayUp(page, scene), scene).toBeLessThan(0)
    }
  })

  test(`scrolling up before the ball is home keeps it in the window at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await open(page)
    await visit(page, 'sakelar')
    await page.locator('#bola').focus()
    await page.keyboard.press('End')
    await page.waitForTimeout(150)
    expect(await wayUp(page, 'sakelar')).toBeLessThan(0)
  })
}

test('any scene can be missing: the ball comes from where it is', async ({ page }) => {
  await page.addInitScript(() => {
    // Before the scripts of the page run, as if the server had left them out.
    addEventListener('DOMContentLoaded', () => {
      for (const id of ['kerja', 'pairdraw', 'awet', 'garis']) {
        document.querySelector(`[data-adegan="${id}"]`)?.remove()
      }
      const [lain, saldo] = ['lain', 'saldo'].map((id) =>
        document.querySelector(`[data-adegan="${id}"]`),
      )
      if (lain && saldo) saldo.parentNode?.insertBefore(lain, saldo)
    })
  })
  await open(page)
  for (const scene of ['lain', 'saldo', 'berkas', 'sakelar', 'tutup']) await visit(page, scene)
  await visit(page, 'lain')
  expect(await away(page, 'lain')).toBeLessThan(1.5)
})

test.describe('sending', () => {
  const fill = async (page: Page) => {
    await page.getByLabel('Mau bikin apa?').fill('Aplikasi stok buat toko bangunan.')
    await page.getByLabel('Nama').fill('Rina Lestari')
    await page.getByLabel('WhatsApp atau email').fill('rina@contoh.id')
    await page.getByRole('button', { name: 'Kirim cerita' }).click()
  }

  test('that worked shrinks the page to the ball with the check in it', async ({ page }) => {
    await stubTurnstile(page)
    await page.goto('/ngobrol')
    await fill(page)
    await expect(page).toHaveURL('/terkirim')
    const drawn = () =>
      page
        .locator('.sent-check path')
        .evaluate((path) => Number.parseFloat(getComputedStyle(path).strokeDashoffset))
    await expect.poll(drawn).toBe(0)
  })

  test('that failed shakes once and keeps every word', async ({ page }) => {
    await stubTurnstile(page)
    await page.route('**/ngobrol', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status: 500 }) : route.fallback(),
    )
    await page.goto('/ngobrol')
    const shakes = page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let count = 0
          document.addEventListener('animationstart', (event) => {
            if (event.animationName !== 'talk-shake') return
            count++
            setTimeout(() => resolve(count), 900)
          })
        }),
    )
    await fill(page)
    expect(await shakes).toBe(1)
    await expect(page.getByLabel('Mau bikin apa?')).toHaveValue('Aplikasi stok buat toko bangunan.')
    await expect(page.getByLabel('Nama')).toHaveValue('Rina Lestari')
    await expect(page.locator('main')).not.toHaveAttribute('data-pulang')
  })
})

for (const viewport of [PHONE, LAPTOP]) {
  test(`reduced motion shows the results without a moving ball at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.locator('#bola')).toBeHidden()

    await page.locator('.lain input[value="OpenHE"]').focus()
    await page.keyboard.press('ArrowDown')
    await expect(chosen(page)).toHaveValue('BoldByte')

    const range = page.getByRole('slider', { name: /hari/i })
    await range.focus()
    await page.keyboard.press('Home')
    const label = page.locator('.garis [data-baca]')
    await expect(label).toBeVisible()
    await expect(label).toHaveText((await range.getAttribute('aria-valuetext')) ?? '')
    expect((await middle(page, '.garis [data-stasiun]')).x).toBeLessThan(2)
    await range.blur()
    await expect(label).toBeHidden()

    await page.locator('.ke-2 input').focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('.sakelar [data-banjir]')).toBeVisible()
    await expect(page.locator('.bar [data-utuh]')).toHaveCount(1)
    expect(await tilt(page, '.tutup [data-huruf]')).toBe(0)
  })
}
