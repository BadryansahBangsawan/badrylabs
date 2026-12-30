import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { readSession } from './owner'

// Who is signed in already is sent home.
test.use({ storageState: { cookies: [], origins: [] } })

const TOTP = '**/api/auth/two-factor/verify-totp'
const RECOVERY = '**/api/auth/two-factor/verify-backup-code'

const refusal = (field?: string) => ({
  error: { code: 'unauthorized', message: 'Refused.', ...(field && { field }) },
})

async function answer(page: Page, url: string, status: number, body: object = {}, wait = 0) {
  const sent: unknown[] = []
  await page.route(url, async (route) => {
    sent.push(route.request().postDataJSON())
    await new Promise((resolve) => setTimeout(resolve, wait))
    // The server would start a session here; without one the dashboard does not open.
    if (status === 200) await page.context().addCookies(readSession())
    await route.fulfill({ status, json: body })
  })
  return sent
}

const open = (page: Page, search = '') =>
  page.goto(`/kode-masuk${search}`, { waitUntil: 'networkidle' })

const field = (page: Page) => page.getByRole('textbox', { name: 'Kode 6 angka' })
const submit = (page: Page) => page.getByRole('button', { name: 'Lanjut' })

test('is one field that takes typing, backspace and a pasted code', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page)
  await expect(page.getByRole('textbox')).toHaveCount(1)
  await expect(field(page)).toHaveAttribute('autocomplete', 'one-time-code')
  await expect(field(page)).toBeFocused()

  await page.keyboard.type('40a7')
  await expect(field(page)).toHaveValue('407')
  await page.keyboard.press('Backspace')
  await expect(field(page)).toHaveValue('40')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')

  await page.evaluate(() => navigator.clipboard.writeText('407 123'))
  await page.keyboard.press('ControlOrMeta+v')
  await expect(field(page)).toHaveValue('407123')
  await expect(page.locator('.entry-digit')).toHaveText(['4', '0', '7', '1', '2', '3'])
})

test('goes to the dashboard after the right code', async ({ page }) => {
  const sent = await answer(page, TOTP, 200, { token: 'contoh' })
  await open(page)
  await field(page).fill('407123')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/')
  expect(sent).toEqual([{ code: '407123' }])
})

for (const [asked, reached] of [
  ['%2Friwayat%3Fdays%3D90', '/riwayat?days=90'],
  ['%2F%2Fevil.example', '/'],
  ['%2F%5Cevil.example', '/'],
  ['https%3A%2F%2Fevil.example', '/'],
] as const) {
  test(`goes on to ${reached} when ${asked} was asked for`, async ({ page }) => {
    await page.route('**/api/auth/sign-in/email', (route) =>
      route.fulfill({ json: { twoFactorRedirect: true } }),
    )
    await answer(page, TOTP, 200)
    await page.goto(`/masuk?ke=${asked}`, { waitUntil: 'networkidle' })
    await page.getByLabel('Email').fill('rina@contoh.id')
    await page.getByLabel('Kata sandi', { exact: true }).fill('kata-sandi-contoh')
    await page.keyboard.press('Enter')
    await field(page).fill('407123')
    await submit(page).click()
    await expect(page).toHaveURL(reached)
  })
}

test('says when the code is short or wrong and keeps it', async ({ page }) => {
  const sent = await answer(page, TOTP, 401, refusal('code'))
  await open(page)
  await field(page).fill('407')
  await submit(page).click()
  await expect(field(page)).toHaveAccessibleDescription('Kodenya harus 6 angka')
  expect(sent).toEqual([])
  await field(page).fill('407123')
  await submit(page).click()
  await expect(field(page)).toHaveAccessibleDescription('Kodenya salah atau sudah lewat')
  await expect(field(page)).toBeFocused()
  await expect(field(page)).toHaveValue('407123')
})

test('leads back to the password when that step is too old', async ({ page }) => {
  await answer(page, TOTP, 401, refusal())
  await open(page)
  await field(page).fill('407123')
  await submit(page).click()
  await page.getByRole('alert').getByRole('link', { name: 'Masuk lagi' }).click()
  await expect(page).toHaveURL('/masuk')
})

test('can be tried again after a failing server', async ({ page }) => {
  await answer(page, TOTP, 500)
  await open(page)
  await field(page).fill('407123')
  await submit(page).click()
  await expect(page.getByRole('alert')).toHaveText('Server nggak menjawab. Coba lagi.')
  await expect(field(page)).toHaveValue('407123')
  await page.unroute(TOTP)
  await answer(page, TOTP, 200)
  await submit(page).click()
  await expect(page).toHaveURL('/')
})

test('sends once on a double tap', async ({ page }) => {
  const sent = await answer(page, TOTP, 401, refusal('code'), 400)
  await open(page)
  await field(page).fill('407123')
  await submit(page).dblclick()
  await expect(page.getByRole('button', { name: 'Lagi dicek…' })).toBeDisabled()
  await expect(field(page)).toHaveAccessibleDescription(/salah/)
  expect(sent).toHaveLength(1)
})

test('lets a recovery code in, and Back returns to the six digits', async ({ page }) => {
  await answer(page, RECOVERY, 401, refusal('code'))
  await open(page)
  await page.getByRole('link', { name: 'Pakai kode pemulihan' }).click()
  await expect(page.getByRole('heading', { name: 'Kode pemulihan' })).toBeVisible()
  const recovery = page.getByRole('textbox', { name: 'Salah satu kode yang kamu simpan' })
  await expect(recovery).toBeFocused()
  await recovery.fill('contoh-12345')
  await submit(page).click()
  await expect(recovery).toHaveAccessibleDescription('Kodenya salah atau sudah dipakai')

  await page.goBack()
  await expect(field(page)).toHaveValue('')
  await page.goForward()
  await page.unroute(RECOVERY)
  const sent = await answer(page, RECOVERY, 200)
  await recovery.fill('contoh-12345')
  await submit(page).click()
  await expect(page).toHaveURL('/')
  expect(sent).toEqual([{ code: 'contoh-12345' }])
})

test('walks by keyboard in reading order', async ({ page }) => {
  await open(page)
  await expect(field(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(submit(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Pakai kode pemulihan' })).toBeFocused()
})

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    test(`has no axe issue and no sideways scroll, ${colorScheme} ${width}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme })
      await page.setViewportSize({ width, height: 844 })
      for (const way of ['', '?cara=pemulihan']) {
        await open(page, way)
        await submit(page).click()
        await expect(page.getByRole('textbox')).toHaveAccessibleDescription('Kodenya belum diisi')
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      }
    })
  }
}
