import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { stubTurnstile } from './turnstile-stub'

const story = {
  text: 'Aplikasi stok buat toko bangunan, tiga cabang.',
  name: 'Rina Lestari',
  contact: 'rina@contoh.id',
}

const text = (page: Page) => page.getByLabel('Mau bikin apa?')
const name = (page: Page) => page.getByLabel('Nama')
const contact = (page: Page) => page.getByLabel('WhatsApp atau email')
const submit = (page: Page) => page.getByRole('button', { name: 'Kirim cerita' })

// The real widget has tests of its own, see turnstile.spec.ts.
test.beforeEach(({ page }) => stubTurnstile(page))

async function open(page: Page, path = '/ngobrol') {
  await page.goto(path, { waitUntil: 'networkidle' })
}

async function fill(page: Page, values = story) {
  await text(page).fill(values.text)
  await name(page).fill(values.name)
  await contact(page).fill(values.contact)
}

async function expectKept(page: Page, values = story) {
  await expect(text(page)).toHaveValue(values.text)
  await expect(name(page)).toHaveValue(values.name)
  await expect(contact(page)).toHaveValue(values.contact)
}

/** Answers the form instead of the server; counts what was sent. */
async function answer(page: Page, status: number, body: object, wait = 0) {
  let count = 0
  await page.route('**/ngobrol', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    count++
    await new Promise((resolve) => setTimeout(resolve, wait))
    await route.fulfill({ status, json: body })
  })
  return () => count
}

test('sends a story and shows the visitor their own contact', async ({ page }) => {
  await open(page)
  await fill(page)
  await submit(page).click()
  await expect(page).toHaveURL('/terkirim')
  await expect(page.getByRole('heading', { name: 'Ceritamu masuk' })).toBeVisible()
  await expect(page.getByText('Saya balas ke rina@contoh.id')).toBeVisible()
  await page.goBack()
  await expect(text(page)).toHaveValue('')
  await expect(submit(page)).toBeEnabled()
})

test('checks the contact at its field when leaving it', async ({ page }) => {
  await open(page)
  await contact(page).fill('0812-34')
  await name(page).focus()
  await expect(contact(page)).toHaveAccessibleDescription('Nomornya kurang lengkap')
  await contact(page).fill('rina@contoh')
  await expect(contact(page)).toHaveAccessibleDescription('')
  await name(page).focus()
  await expect(contact(page)).toHaveAccessibleDescription('Emailnya kurang lengkap')
})

test('names every mistake, goes to the first, sends nothing', async ({ page }) => {
  const count = await answer(page, 201, { id: 'sty_1' })
  await open(page)
  await submit(page).click()
  await expect(text(page)).toHaveAccessibleDescription('Ceritain dikit lagi, minimal 10 huruf')
  await expect(name(page)).toHaveAccessibleDescription('Namanya belum diisi')
  await expect(contact(page)).toHaveAccessibleDescription('Isi salah satu, biar bisa saya balas')
  await expect(text(page)).toBeFocused()
  expect(count()).toBe(0)
})

test('keeps every word after a reload', async ({ page }) => {
  await open(page)
  await fill(page)
  await page.reload({ waitUntil: 'networkidle' })
  await expectKept(page)
})

for (const [code, status, message] of [
  ['internal', 500, 'Belum terkirim. Ceritamu masih di sini, coba lagi.'],
  ['rate_limited', 429, 'Kebanyakan kiriman. Ceritamu masih di sini, coba lagi nanti.'],
  ['bot_check_failed', 403, 'Pengecekan robotnya gagal. Coba lagi, atau lewat WhatsApp aja.'],
] as const) {
  test(`keeps every word when the server answers ${code}`, async ({ page }) => {
    await answer(page, status, { error: { code, message: 'Contoh.' } })
    await open(page)
    await fill(page)
    await submit(page).click()
    await expect(page.getByRole('alert')).toHaveText(message)
    await expectKept(page)
    await page.unroute('**/ngobrol')
    await submit(page).click()
    await expect(page).toHaveURL('/terkirim')
  })
}

test('says offline before anything is sent', async ({ page, context }) => {
  const count = await answer(page, 201, { id: 'sty_1' })
  await open(page)
  await fill(page)
  await context.setOffline(true)
  await expect(page.getByRole('alert')).toContainText('Kamu lagi offline')
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('Kamu lagi offline')
  expect(count()).toBe(0)
  await context.setOffline(false)
  await expect(page.getByRole('alert')).toHaveText('')
  await expectKept(page)
})

test('sends once on a double tap and is locked meanwhile', async ({ page }) => {
  const count = await answer(page, 500, {}, 400)
  await open(page)
  await fill(page)
  await submit(page).dblclick()
  await expect(page.getByRole('button', { name: 'Lagi dikirim…' })).toBeDisabled()
  await expect(page.getByRole('alert')).toContainText('Belum terkirim')
  expect(count()).toBe(1)
})

test('takes the contact links from the data', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('link', { name: 'DM @badry.labs' })).toHaveAttribute(
    'href',
    'https://ig.me/m/badry.labs',
  )
  await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
    'href',
    'https://wa.me/6285244304050',
  )
})

test('has a trap that people and screen readers never meet', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('textbox')).toHaveCount(3)
  await expect(page.locator('[data-turnstile]')).toHaveCount(1)
  const stops = [text(page), name(page), contact(page), submit(page)]
  for (const stop of stops) {
    await page.keyboard.press('Tab')
    await expect(stop).toBeFocused()
  }
  for (const link of ['Privasi', 'DM @badry.labs', 'WhatsApp', 'Tutup']) {
    await page.keyboard.press('Tab')
    await expect(page.getByRole('link', { name: link })).toBeFocused()
  }
})

test('closes to the page the visitor came from', async ({ page }) => {
  await open(page, '/')
  await page.evaluate(() => {
    window.location.href = '/ngobrol?dari=beranda'
  })
  await expect(page).toHaveURL('/ngobrol?dari=beranda')
  await page.waitForLoadState('networkidle')
  await page.getByRole('link', { name: 'Tutup' }).click()
  await expect(page).toHaveURL('/')
})

test('speaks English under /en', async ({ page }) => {
  await open(page, '/en/ngobrol')
  await page.getByRole('button', { name: 'Send it over' }).click()
  await expect(page.getByLabel('Name')).toHaveAccessibleDescription('What’s your name?')
  await page.getByLabel('What do you want to build?').fill('A stock app for three shops.')
  await page.getByLabel('Name').fill('Rina')
  await page.getByLabel('WhatsApp or email').fill('+62 812-3456-7890')
  await page.getByRole('button', { name: 'Send it over' }).click()
  await expect(page).toHaveURL('/en/terkirim')
  await expect(page.getByText('I’ll reply to +62 812-3456-7890')).toBeVisible()
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('says the robot check could not run, names WhatsApp and keeps every word', async ({
    page,
  }) => {
    await open(page)
    await fill(page)
    await submit(page).click()
    await expect(page.getByRole('alert')).toHaveText(
      'Pengecekan robotnya gagal. Coba lagi, atau lewat WhatsApp aja.',
    )
    await expect(page.getByRole('link', { name: 'WhatsApp' })).toBeVisible()
    await expectKept(page)
  })

  test('answers a mistake at the field and keeps every word', async ({ page }) => {
    const wrong = { ...story, contact: '0812-34' }
    await open(page)
    await fill(page, wrong)
    await submit(page).click()
    await expect(contact(page)).toHaveAccessibleDescription('Nomornya kurang lengkap')
    await expectKept(page, wrong)
  })
})

for (const width of [390, 768, 1440]) {
  test(`has no axe issue and holds long words at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await answer(page, 500, {})
    await open(page)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    const long = {
      text: 'panjang'.repeat(286).slice(0, 2000),
      name: 'Siti Nurhaliza Rahmawati Putri Kusumaningtyas Wulandari Maharani Dewi Anggraini'.slice(
        0,
        80,
      ),
      contact: `${'panjang.sekali.'.repeat(7)}a@contoh.id`,
    }
    await fill(page, long)
    await submit(page).click()
    await expect(page.getByRole('alert')).toContainText('Belum terkirim')
    await expectKept(page, long)
    expect(await page.locator('form').evaluate((el) => getComputedStyle(el).animationName)).toBe(
      'none',
    )
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)

    await page.unroute('**/ngobrol')
    await submit(page).click()
    await expect(page).toHaveURL('/terkirim')
    await expect(page.getByText(long.contact)).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}
