import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

// Who is signed in already is sent home.
test.use({ storageState: { cookies: [], origins: [] } })

const SIGN_IN = '**/api/auth/sign-in/email'

const refusal = (field?: string) => ({
  error: { code: 'unauthorized', message: 'Refused.', ...(field && { field }) },
})

/** Answers the sign-in call and keeps what was sent. */
async function answer(page: Page, status: number, body: object, headers = {}, wait = 0) {
  const sent: unknown[] = []
  await page.route(SIGN_IN, async (route) => {
    sent.push(route.request().postDataJSON())
    await new Promise((resolve) => setTimeout(resolve, wait))
    await route.fulfill({ status, json: body, headers })
  })
  return sent
}

async function open(page: Page) {
  await page.goto('/masuk', { waitUntil: 'networkidle' })
}

async function fill(page: Page) {
  await page.getByLabel('Email').fill('rina@contoh.id')
  await page.getByLabel('Kata sandi', { exact: true }).fill('kata-sandi-contoh')
}

const submit = (page: Page) => page.getByRole('button', { name: 'Masuk', exact: true })

test('says why it came by itself', async ({ page }) => {
  await page.goto('/masuk?alasan=habis&ke=%2Friwayat')
  await expect(page.getByText('Sesi kamu habis. Masuk lagi, ya.')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
})

test('goes on to the code after the right password', async ({ page }) => {
  const sent = await answer(page, 200, { twoFactorRedirect: true })
  await open(page)
  await fill(page)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/kode-masuk')
  expect(sent).toEqual([{ email: 'rina@contoh.id', password: 'kata-sandi-contoh' }])
})

test('says at the field what is missing, without a request', async ({ page }) => {
  const sent = await answer(page, 200, {})
  await open(page)
  await submit(page).click()
  const email = page.getByLabel('Email')
  await expect(email).toHaveAccessibleDescription('Emailnya belum diisi')
  await expect(email).toBeFocused()
  await email.fill('rina@contoh')
  await submit(page).click()
  await expect(email).toHaveAccessibleDescription('Emailnya belum lengkap')
  expect(sent).toEqual([])
})

test('keeps everything typed after a wrong password', async ({ page }) => {
  await answer(page, 401, refusal('password'))
  await open(page)
  await fill(page)
  await submit(page).click()
  const password = page.getByLabel('Kata sandi', { exact: true })
  await expect(password).toHaveAccessibleDescription('Email atau kata sandinya salah')
  await expect(password).toBeFocused()
  await expect(password).toHaveValue('kata-sandi-contoh')
  await expect(page.getByLabel('Email')).toHaveValue('rina@contoh.id')
})

test('says how long to wait after too many attempts', async ({ page }) => {
  await answer(page, 429, {}, { 'retry-after': '290' })
  await open(page)
  await fill(page)
  await submit(page).click()
  await expect(page.getByRole('alert')).toHaveText('Kebanyakan nyoba. Coba lagi 5 menit lagi.')
})

test('can be tried again after a failing server', async ({ page }) => {
  await answer(page, 500, {})
  await open(page)
  await fill(page)
  await submit(page).click()
  await expect(page.getByRole('alert')).toHaveText('Server nggak menjawab. Coba lagi.')
  await page.unroute(SIGN_IN)
  await answer(page, 200, { twoFactorRedirect: true })
  await submit(page).click()
  await expect(page).toHaveURL('/kode-masuk')
})

test('says so when offline', async ({ page, context }) => {
  await open(page)
  await fill(page)
  await context.setOffline(true)
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('Kamu lagi offline')
})

test('sends once on a double tap and is locked meanwhile', async ({ page }) => {
  const sent = await answer(page, 401, refusal('password'), {}, 400)
  await open(page)
  await fill(page)
  await submit(page).dblclick()
  await expect(page.getByRole('button', { name: 'Lagi masuk…' })).toBeDisabled()
  await expect(page.getByLabel('Kata sandi', { exact: true })).toHaveAccessibleDescription(/salah/)
  expect(sent).toHaveLength(1)
})

test('shows and hides the password; reads fields a password manager filled', async ({ page }) => {
  const sent = await answer(page, 200, { twoFactorRedirect: true })
  await open(page)
  const password = page.getByLabel('Kata sandi', { exact: true })
  await expect(page.getByLabel('Email')).toHaveAttribute('autocomplete', 'username')
  await expect(password).toHaveAttribute('autocomplete', 'current-password')
  // Written straight into the fields, without the events React listens to.
  await page.getByLabel('Email').evaluate((el: HTMLInputElement) => {
    el.value = 'rina@contoh.id'
  })
  await password.evaluate((el: HTMLInputElement) => {
    el.value = 'dari-pengelola'
  })
  await page.getByRole('button', { name: 'Lihat kata sandi' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Sembunyikan kata sandi' }).click()
  await expect(password).toHaveAttribute('type', 'password')
  await submit(page).click()
  await expect(page).toHaveURL('/kode-masuk')
  expect(sent).toEqual([{ email: 'rina@contoh.id', password: 'dari-pengelola' }])
})

test('walks by keyboard in reading order', async ({ page }) => {
  await open(page)
  const stops = [
    page.getByLabel('Email'),
    page.getByLabel('Kata sandi', { exact: true }),
    page.getByRole('button', { name: 'Lihat kata sandi' }),
    submit(page),
  ]
  for (const stop of stops) {
    await page.keyboard.press('Tab')
    await expect(stop).toBeFocused()
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    test(`has no axe issue and no sideways scroll, ${colorScheme} ${width}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 844 })
      await open(page)
      await page.getByLabel('Email').fill(`${'panjang.sekali.'.repeat(12)}@contoh.id`)
      await submit(page).click()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    })
  }
}
