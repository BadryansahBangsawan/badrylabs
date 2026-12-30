import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { ball, comesToRest, LAPTOP, open, PHONE } from './page'

/** Every scene with the colours of the bar over it. */
const SCENES = [
  ['beranda', 'gelap'],
  ['kerja', 'kerja'],
  ['saldo', 'saldo'],
  ['berkas', 'berkas'],
  ['pairdraw', 'pairdraw'],
  ['awet', 'awet'],
  ['lain', 'lain'],
  ['garis', 'garis'],
  ['sakelar', 'sakelar'],
  ['tutup', 'tutup'],
] as const

/** Brings a scene into the window at the moment its ball rests. */
const show = (page: Page, scene: string) =>
  page.evaluate((id) => {
    const section = document.querySelector(`[data-adegan="${id}"]`) as HTMLElement
    const held = section.offsetHeight - innerHeight
    window.scrollTo(0, section.offsetTop + (id === 'beranda' ? 0 : held * 0.7))
  }, scene)

for (const viewport of [
  PHONE,
  { width: 768, height: 1024 },
  LAPTOP,
  { width: 1920, height: 1080 },
]) {
  test(`the ball rests at its place in every scene at ${viewport.width}`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await open(page)
    for (const [scene, bar] of SCENES) {
      await show(page, scene)
      await comesToRest(page, scene)
      // The ring of CatatBerkas still springs when the ball already lies in it.
      const off = async () => {
        const drawn = await page
          .locator(`[data-adegan="${scene}"] [data-stasiun]`)
          .evaluate((element) => element.getBoundingClientRect().width / 2)
        return Math.abs((await ball(page)).r - drawn)
      }
      await expect.poll(off, scene).toBeLessThan(0.5)
      await expect(page.locator('.bar')).toHaveAttribute('data-bar', bar)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width)
  })
}

test('it is white in Pairdraw, carries its icon as a handle, and Tab reaches it', async ({
  page,
}) => {
  await open(page)
  const body = page.locator('.bola-badan')
  await show(page, 'pairdraw')
  await expect(body).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await show(page, 'awet')
  await expect(body).toHaveCSS('background-color', 'rgb(255, 90, 31)')
  await expect(page.locator('.bola-ikon-awet')).toHaveCSS('opacity', '1')
  await show(page, 'saldo')
  await expect(page.locator('.bola-ikon-awet')).toHaveCSS('opacity', '0')
  await comesToRest(page, 'saldo')

  await page.locator('.bar-ngobrol').focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('#bola')).toBeFocused()
  await expect(page.locator('#bola')).toHaveCSS('outline-color', 'rgb(255, 255, 255)')
})

test('a chosen row and a chosen step take the ball with them', async ({ page }) => {
  await open(page)
  await show(page, 'lain')
  await comesToRest(page, 'lain')
  const row = await ball(page)
  await page.getByText('BoldByte').click()
  await comesToRest(page, 'lain')
  expect((await ball(page)).y - row.y).toBeGreaterThan(200)

  await show(page, 'sakelar')
  await comesToRest(page, 'sakelar')
  const knob = await ball(page)
  await page.locator('.ke-3 .titik').click()
  await comesToRest(page, 'sakelar')
  expect((await ball(page)).x - knob.x).toBeGreaterThan(300)
  await expect(page.locator('.bola-badan')).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(page.locator('.bola-ikon-3')).toHaveCSS('opacity', '1')
  await expect(page.getByRole('heading', { name: 'Beres', exact: true })).toBeVisible()
})

test('nothing is cut off on a short phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await open(page)
  for (const [scene] of SCENES) {
    const below = await page.locator(`[data-adegan="${scene}"]`).evaluate((section) => {
      const stage = section.firstElementChild as HTMLElement
      const end = stage.getBoundingClientRect().bottom
      return [...stage.querySelectorAll('a, h2, h3, footer, .nama')]
        .filter((element) => element.getBoundingClientRect().bottom > end + 1)
        .map((element) => element.textContent)
    })
    expect(below, scene).toEqual([])
  }
})

for (const [path, viewport] of [
  ['/', PHONE],
  ['/', LAPTOP],
  ['/en', PHONE],
  ['/en', LAPTOP],
] as const) {
  test(`axe finds nothing serious in any scene of ${path} at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await open(page, { path })
    for (const [scene] of SCENES) {
      await show(page, scene)
      await comesToRest(page, scene)
      const { violations } = await new AxeBuilder({ page })
        .include(`[data-adegan="${scene}"]`)
        .include('.bar')
        .include('#bola')
        .analyze()
      const serious = violations.filter(
        ({ impact }) => impact === 'serious' || impact === 'critical',
      )
      expect(serious.map(({ id, nodes }) => [scene, id, nodes[0]?.html])).toEqual([])
    }
  })
}

test('/en is the same page in English, and its ball speaks English', async ({ page }) => {
  await open(page, { path: '/en' })
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page).toHaveTitle('badry.labs: One person, five apps')
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/en$/)
  await expect(page.locator('meta[name="description"]').last()).toHaveAttribute(
    'content',
    /^Websites and apps/,
  )
  await expect(page.getByRole('button', { name: 'Push the ball' })).toBeVisible()
  await show(page, 'kerja')
  await expect(page.getByRole('slider', { name: /Pull the ball/ })).toHaveAttribute(
    'aria-valuetext',
    'Clocked in, 07:54',
  )
})

test('the switch between ID and EN works without script', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: PHONE })
  await page.goto('/')
  await page.getByRole('link', { name: /^EN/ }).click()
  await expect(page).toHaveURL(/\/en$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('One person,five apps')
  await page.getByRole('link', { name: /^ID/ }).click()
  await expect(page).toHaveURL(/:\d+\/$/)
  await page.close()
})

test('no script: every scene stands with its words, links and ball', async ({ browser }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: PHONE })
  await page.goto('/')
  for (const [scene] of SCENES) {
    await expect(page.locator(`[data-adegan="${scene}"] [data-stasiun]`)).toHaveCSS(
      'background-color',
      scene === 'pairdraw' ? 'rgb(255, 255, 255)' : 'rgb(255, 90, 31)',
    )
  }
  for (const name of [
    'Satu bola, satu transaksi',
    'Kertas masuk, PDF keluar',
    'Gambar bareng agen AI',
    'Batas ngecas, kamu yang tarik',
    'Punya ide? Geser',
  ]) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  await expect(page.getByRole('link', { name: 'Unduh untuk Mac' })).toHaveAttribute(
    'href',
    '/unduh/pairdraw/mac',
  )
  await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa/,
  )
  await page.close()
})
