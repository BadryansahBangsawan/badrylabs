import AxeBuilder from '@axe-core/playwright'
import type { Page, Request } from '@playwright/test'
import { expect, test } from './fixtures'
import { PHONE } from './page'
import { SCRIPT, stubTurnstile } from './turnstile-stub'

const WARNING = 'Pengecekan robotnya gagal. Coba lagi, atau lewat WhatsApp aja.'
const submit = (page: Page) => page.getByRole('button', { name: 'Kirim cerita' })

interface Widget {
  options: Record<string, unknown> & Record<string, () => void>
  resets: number
  issue(): void
}
type WithWidget = Window & { widget: Widget; holdToken?: boolean }

async function fill(page: Page) {
  await page.getByLabel('Mau bikin apa?').fill('Aplikasi stok buat toko bangunan.')
  await page.getByLabel('Nama').fill('Rina Lestari')
  await page.getByLabel('WhatsApp atau email').fill('rina@contoh.id')
}

const open = (page: Page) => page.goto('/ngobrol', { waitUntil: 'networkidle' })

/** The posts of the form, each answered with `status`. */
async function posts(page: Page, ...statuses: number[]) {
  const sent: Request[] = []
  await page.route('**/ngobrol', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const status = statuses[sent.push(route.request()) - 1] ?? 201
    return route.fulfill({ status, json: status < 300 ? { id: 'sty_1' } : {} })
  })
  return sent
}

const tokenOf = (request?: Request) =>
  request?.postData()?.match(/name="cf-turnstile-response"\r\n\r\n([^\r]*)/)?.[1]

test('asks Cloudflare for nothing until the visitor starts on the form', async ({ page }) => {
  await stubTurnstile(page)
  const asked: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('challenges.cloudflare.com')) asked.push(request.url())
  })
  await open(page)
  expect(asked).toEqual([])
  const box = await page.locator('form').boundingBox()

  await page.getByLabel('Mau bikin apa?').focus()
  await expect.poll(() => asked.length).toBe(1)
  await page.getByLabel('Nama').fill('Rina')
  expect(asked).toHaveLength(1)
  expect(await page.locator('form').boundingBox()).toEqual(box)
  expect(await page.evaluate(() => (window as unknown as WithWidget).widget.options)).toMatchObject(
    {
      sitekey: '1x00000000000000000000AA',
      theme: 'light',
      language: 'id',
      appearance: 'interaction-only',
      'refresh-expired': 'auto',
    },
  )
})

for (const [width, size] of [
  [320, 'compact'],
  [390, 'flexible'],
  [1440, 'flexible'],
] as const) {
  test(`asks for the ${size} widget at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await stubTurnstile(page)
    await open(page)
    await page.getByLabel('Nama').focus()
    await page.waitForFunction(() => (window as unknown as WithWidget).widget?.options)
    expect(await page.evaluate(() => (window as unknown as WithWidget).widget.options.size)).toBe(
      size,
    )
  })
}

test('sends a new token after a send that failed', async ({ page }) => {
  await stubTurnstile(page)
  const sent = await posts(page, 500)
  await open(page)
  await fill(page)
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('Belum terkirim')
  await submit(page).click()
  await expect(page).toHaveURL(/terkirim|ngobrol/)
  await expect.poll(() => sent.length).toBe(2)
  expect(sent.map(tokenOf)).toEqual(['token-1', 'token-2'])
})

test('waits for the next token when the last one has expired', async ({ page }) => {
  await stubTurnstile(page)
  const sent = await posts(page)
  await open(page)
  await fill(page)
  await page.evaluate(() =>
    (window as unknown as WithWidget).widget.options['expired-callback']?.(),
  )
  await submit(page).click()
  await expect(page.getByRole('button', { name: 'Lagi dikirim…' })).toBeDisabled()
  expect(sent).toHaveLength(0)
  await page.evaluate(() => (window as unknown as WithWidget).widget.issue())
  await expect.poll(() => sent.length).toBe(1)
  expect(tokenOf(sent[0])).toBe('token-2')
})

test('takes its place in the form only while the visitor has to click', async ({ page }) => {
  await page.addInitScript(() => {
    ;(window as unknown as WithWidget).holdToken = true
  })
  await stubTurnstile(page)
  await open(page)
  await page.getByLabel('Nama').focus()
  const box = page.locator('[data-turnstile]')
  await expect(box).toHaveCSS('position', 'absolute')
  const call = (name: string) =>
    page.evaluate((key) => (window as unknown as WithWidget).widget.options[key]?.(), name)
  await page.waitForFunction(() => (window as unknown as WithWidget).widget?.options)
  await call('before-interactive-callback')
  await expect(box).toHaveCSS('position', 'static')
  await call('after-interactive-callback')
  await expect(box).toHaveCSS('position', 'absolute')
})

for (const [what, block] of [
  ['the script is blocked', (page: Page) => page.route(SCRIPT, (route) => route.abort())],
  [
    'the widget fails',
    async (page: Page) => {
      await page.addInitScript(() => {
        ;(window as unknown as WithWidget).holdToken = true
      })
      await stubTurnstile(page)
    },
  ],
] as const) {
  test(`names WhatsApp and sends nothing when ${what}`, async ({ page }) => {
    await block(page)
    const sent = await posts(page)
    await open(page)
    await fill(page)
    await submit(page).click()
    if (what === 'the widget fails') {
      await page.waitForFunction(() => (window as unknown as WithWidget).widget?.options)
      await page.evaluate(() =>
        (window as unknown as WithWidget).widget.options['error-callback']?.(),
      )
    }
    await expect(page.getByRole('alert')).toHaveText(WARNING)
    await expect(page.getByRole('link', { name: 'WhatsApp' })).toBeVisible()
    await expect(page.getByLabel('Nama')).toHaveValue('Rina Lestari')
    await expect(submit(page)).toBeEnabled()
    expect(sent).toHaveLength(0)
  })
}

/** Needs the network: Cloudflare's own script, with its test key, under the site's policy. */
test('runs the real widget under the policy and sends its token', async ({ page }) => {
  await page.setViewportSize(PHONE)
  const posted: Request[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/ngobrol') {
      posted.push(request)
    }
  })
  await open(page)
  await fill(page)
  await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/DUMMY/)
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(PHONE.width)
  await submit(page).click()
  await expect(page).toHaveURL('/terkirim')
  expect(tokenOf(posted[0])).toContain('DUMMY')
})
