import { open, serveApi } from './api'
import { serveControl } from './control'
import { expect, test } from './fixtures'

const dock = { name: 'Menu utama' }

test('keeps app and period in the address across screens and Back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveApi(page)
  await open(page, '/')
  await page.getByRole('link', { name: 'CatatKerja', exact: true }).click()
  await expect(page).toHaveURL('/?app=catatkerja')
  await expect(page.getByRole('link', { name: 'CatatKerja', exact: true })).toHaveAttribute(
    'aria-current',
  )
  await expect(page.getByRole('link', { name: 'Semua', exact: true })).not.toHaveAttribute(
    'aria-current',
  )
  await page.getByLabel('Rentang waktu').selectOption('90')
  await expect(page).toHaveURL('/?app=catatkerja&days=90')
  await page.getByRole('navigation', dock).getByRole('link', { name: 'Riwayat' }).click()
  await expect(page).toHaveURL('/riwayat?app=catatkerja&days=90')
  await page.goBack()
  await expect(page).toHaveURL('/?app=catatkerja&days=90')
  await expect(page.getByLabel('Rentang waktu')).toHaveValue('90')
  await page.getByRole('link', { name: 'Semua', exact: true }).click()
  await expect(page).toHaveURL('/?days=90')
})

test('asks for the numbers of a chosen app once', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/?app=catatkerja')
  await expect(page.getByRole('heading', { name: 'Absensi' })).toBeVisible()
  expect([...api.reads].sort()).toEqual([
    '/api/v1/apps/catatkerja/details',
    '/api/v1/overview?days=30&app=catatkerja',
  ])
})

test('reads a day with the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveApi(page)
  await open(page, '/')
  const ball = page.getByRole('slider', { name: 'Hari' })
  await expect(ball).toHaveAttribute('aria-valuenow', '29')
  const today = await ball.boundingBox()
  if (!today) throw new Error('The ball is not on the screen')
  // The first day is at the left edge, so a third of the way is day ten.
  const x = ((today.x + today.width / 2) * 10) / 29
  await page.mouse.move(x, today.y + 60)
  await expect(ball).toHaveAttribute('aria-valuenow', '10')
  await expect(ball).toHaveAttribute('aria-valuetext', /, 23 orang/)
  await page.mouse.move(x, 20)
  await expect(ball).toHaveAttribute('aria-valuenow', '29')
})

test('reads a day with the arrow keys', async ({ page }) => {
  await serveApi(page)
  await open(page, '/')
  const ball = page.getByRole('slider', { name: 'Hari' })
  await ball.focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(ball).toHaveAttribute('aria-valuenow', '27')
  await page.keyboard.press('Home')
  await expect(ball).toHaveAttribute('aria-valuenow', '0')
  await page.keyboard.press('Escape')
  await expect(ball).toHaveAttribute('aria-valuenow', '29')
})

test('says it is offline and from when the numbers are', async ({ page, context }) => {
  await serveApi(page)
  await open(page, '/')
  await context.setOffline(true)
  await expect(page.getByText(/Offline, data \d\d\.\d\d/)).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('42')
  await context.setOffline(false)
  await expect(page.getByText(/Offline, data/)).toHaveCount(0)
})

test('comes back with Coba lagi after an error', async ({ page }) => {
  const api = await serveApi(page)
  api.down = true
  await page.goto('/')
  await expect(page.getByText('Data nggak bisa dimuat')).toBeVisible()
  api.down = false
  await page.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('42')
})

test('has the chosen theme in the first HTML, before any script', async ({ page, browser }) => {
  await serveApi(page)
  await open(page, '/pengaturan')
  await page.getByText('Gelap', { exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  const cookies = await page.context().cookies()
  const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: 'light' })
  await context.addCookies(cookies)
  const still = await context.newPage()
  await still.goto(new URL('/', page.url()).href)
  await expect(still.locator('html')).toHaveCSS('background-color', 'rgb(12, 13, 14)')
  await context.close()
})

/** The screens with a dock on a phone, each at its longest. */
const DOCKED = [
  '/',
  '/pengguna',
  '/pengguna?app=catatkerja',
  '/pengguna?app=catatkerja&hal=60',
  '/pengguna?app=catatkerja&lihat=usaha',
  '/pengumuman?app=catatkerja',
  '/riwayat',
  '/situs',
]

// A phone with a home button, and one with a line at the bottom of the screen.
for (const inset of [0, 34]) {
  test(`ends every screen above the dock, ${inset} px kept free by the phone`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const devtools = await page.context().newCDPSession(page)
    await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: inset } })
    await serveControl(page, 'panjang')
    for (const path of DOCKED) {
      await open(page, path)
      const room = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight)
        const dock = document.querySelector('nav[aria-label="Menu utama"] ul')
        const lowest = [
          ...document.querySelectorAll('main :is(a, button, input, textarea, p, span)'),
        ]
          .filter((el) => el.checkVisibility() && !el.closest('.fixed'))
          .map((el) => el.getBoundingClientRect().bottom)
        return (dock?.getBoundingClientRect().top ?? 0) - Math.max(...lowest)
      })
      expect.soft(room, path).toBeGreaterThanOrEqual(40)
    }
  })
}
