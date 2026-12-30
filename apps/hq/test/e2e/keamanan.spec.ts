import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { SAMPLE_CODES } from '../../src/data/care-samples'
import { open, serveApi } from './api'
import { expect, test } from './fixtures'

const PASSWORD = 'kata-sandi-contoh'
const CODE = '407123'

async function start(page: Page, row: RegExp) {
  const api = await serveApi(page)
  await open(page, '/pengaturan')
  await page.getByRole('button', { name: row }).click()
  return api
}

const button = (page: Page, name: string) =>
  page.getByRole('dialog').getByRole('button', { name, exact: true })

/** The alerts of fields without a problem are there too, empty. */
const problem = (page: Page) => page.getByRole('dialog').getByRole('alert').filter({ hasText: /./ })

const axe = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations

test('changes the password after checking both fields', async ({ page }) => {
  const api = await start(page, /^Ganti kata sandi/)
  const current = page.getByLabel('Kata sandi sekarang', { exact: true })
  const next = page.getByLabel('Kata sandi baru, minimal 12 karakter', { exact: true })
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(/Perangkat lain langsung/)
  await expect(current).toBeFocused()
  await next.fill('pendek')
  await button(page, 'Ganti kata sandi').click()
  await expect(current).toHaveAccessibleDescription('Kata sandinya belum diisi')
  await expect(next).toHaveAccessibleDescription('Minimal 12 karakter')
  const code = page.getByLabel('Kode autentikator')
  await expect(code).toHaveAccessibleDescription('Kodenya harus 6 angka')
  expect(api.changes).toEqual([])

  await current.fill('salah')
  await next.fill('kata-sandi-yang-baru')
  await code.fill(CODE)
  await button(page, 'Ganti kata sandi').click()
  await expect(current).toHaveAccessibleDescription('Kata sandinya salah.')
  await expect(next).toHaveValue('kata-sandi-yang-baru')

  await current.fill(PASSWORD)
  await button(page, 'Ganti kata sandi').dblclick()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Ganti kata sandi/ })).toContainText(
    'Baru diganti',
  )
  await expect(page.getByRole('button', { name: /^Perangkat yang masuk/ })).toContainText('1')
  expect(api.changes.slice(1)).toEqual([
    {
      call: 'POST /api/v1/security/password',
      body: { currentPassword: PASSWORD, newPassword: 'kata-sandi-yang-baru', totp: CODE },
    },
  ])
})

test('sets up the authenticator again and shows the recovery codes once', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const api = await start(page, /^Autentikator/)
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(/berhenti jalan/)
  await page.getByLabel('Kata sandi', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Kode autentikator').fill(CODE)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('img', { name: 'Kode QR autentikator' })).toBeVisible()
  expect(await axe(page)).toEqual([])
  await button(page, 'Salin kunci').click()
  await expect(button(page, 'Tersalin')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'CONTOHKUNCIBUKANASLI234567ABCDEF',
  )

  const code = page.getByLabel('Kode autentikator')
  await code.fill('000 000')
  await button(page, 'Pakai yang baru').click()
  await expect(code).toHaveAccessibleDescription('Kodenya salah atau sudah lewat.')
  await code.fill('407123')
  await button(page, 'Pakai yang baru').click()

  await expect(page.getByRole('heading', { name: 'Simpan kode pemulihan' })).toBeVisible()
  expect(await axe(page)).toEqual([])
  await button(page, 'Salin semua kode').click()
  await expect(button(page, 'Tersalin')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(SAMPLE_CODES.join('\n'))
  await page.keyboard.press('Escape')
  await expect(page.getByText(SAMPLE_CODES[0] as string)).toBeVisible()
  await button(page, 'Sudah saya simpan').click()
  await expect(page.getByText(SAMPLE_CODES[0] as string)).toHaveCount(0)
  expect(api.changes.map(({ call }) => call)).toEqual([
    'POST /api/v1/security/authenticator',
    'POST /api/v1/security/authenticator/verify',
    'POST /api/v1/security/authenticator/verify',
  ])
})

test('makes new recovery codes only with the password and a code', async ({ page }) => {
  const api = await start(page, /^Kode pemulihan/)
  await button(page, 'Buat kode baru').click()
  const password = page.getByLabel('Kata sandi', { exact: true })
  await expect(password).toHaveAccessibleDescription('Kata sandinya belum diisi')
  await password.fill('salah')
  const code = page.getByLabel('Kode autentikator')
  await code.fill('000000')
  await button(page, 'Buat kode baru').click()
  await expect(password).toHaveAccessibleDescription('Kata sandinya salah.')
  await password.fill(PASSWORD)
  await button(page, 'Buat kode baru').click()
  await expect(code).toHaveAccessibleDescription('Kodenya salah atau sudah lewat.')
  await code.fill(CODE)
  await button(page, 'Buat kode baru').click()
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveText(SAMPLE_CODES)
  expect(api.changes.at(-1)?.body).toEqual({ password: PASSWORD, totp: CODE })
})

test('signs out one device after asking', async ({ page }) => {
  const api = await start(page, /^Perangkat yang masuk/)
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Keluarkan Chrome di Mac' })).toHaveCount(0)
  await button(page, 'Keluarkan Aplikasi Android').click()
  await expect(page.getByRole('heading', { name: 'Keluarkan Aplikasi Android?' })).toBeVisible()
  expect(api.changes).toEqual([])
  await button(page, 'Keluarkan perangkat').click()
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(1)
  expect(api.changes).toEqual([{ call: 'DELETE /api/v1/sessions/ses_2', body: null }])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /^Perangkat yang masuk/ })).toBeFocused()
  await expect(page.getByRole('button', { name: /^Perangkat yang masuk/ })).toContainText('1')
})

test('signs out everywhere and lands on the sign-in', async ({ page }) => {
  const api = await start(page, /^Perangkat yang masuk/)
  await button(page, 'Keluarkan semua').click()
  await expect(page.getByRole('dialog')).toHaveAccessibleDescription(/termasuk perangkat ini/)
  await button(page, 'Keluarkan semua').click()
  await expect(page).toHaveURL('/masuk')
  expect(api.changes).toEqual([{ call: 'DELETE /api/v1/sessions', body: null }])
})

test('says when a change does not reach the server', async ({ page }) => {
  const api = await start(page, /^Perangkat yang masuk/)
  await button(page, 'Keluarkan Aplikasi Android').click()
  api.down = true
  await button(page, 'Keluarkan perangkat').click()
  await expect(page.getByText('Server nggak menjawab. Coba lagi.')).toBeVisible()
  await button(page, 'Batal').click()
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2)
})

test('takes a recovery code when the phone is gone', async ({ page }) => {
  const api = await start(page, /^Autentikator/)
  const codes = page.getByRole('button', { name: /^Kode pemulihan/, includeHidden: true })
  const left = Number((await codes.textContent())?.match(/\d+/)?.[0])
  await page.getByLabel('Kata sandi', { exact: true }).fill(PASSWORD)
  await button(page, 'HP-nya hilang? Pakai kode pemulihan').click()
  const recovery = page.getByLabel('Salah satu kode yang kamu simpan')
  await button(page, 'Lanjut').click()
  await expect(recovery).toHaveAccessibleDescription('Kodenya belum diisi')
  await recovery.fill('salah')
  await button(page, 'Lanjut').click()
  await expect(recovery).toHaveAccessibleDescription('Kodenya salah atau sudah dipakai.')
  await recovery.fill('contoh-12345')
  await button(page, 'Lanjut').click()
  await expect(page.getByRole('img', { name: 'Kode QR autentikator' })).toBeVisible()
  expect(api.changes.at(-1)?.body).toEqual({ password: PASSWORD, recoveryCode: 'contoh-12345' })
  // Spent already, also when the setup is left here.
  await button(page, 'Batal').click()
  await expect(codes).toContainText(`Sisa ${left - 1}`)
})

test('says how long to wait after too many tries', async ({ page }) => {
  await start(page, /^Kode pemulihan/)
  await page.route('**/api/v1/security/recovery-codes', (route) =>
    route.fulfill({
      status: 429,
      headers: { 'retry-after': '840' },
      json: { error: { code: 'rate_limited', message: 'Slow down.' } },
    }),
  )
  await page.getByLabel('Kata sandi', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Kode autentikator').fill(CODE)
  await button(page, 'Buat kode baru').click()
  await expect(problem(page)).toHaveText('Kebanyakan nyoba. Coba lagi 14 menit lagi.')
})

test('starts the authenticator again when the setup is too old', async ({ page }) => {
  await start(page, /^Autentikator/)
  const message = 'Penyiapan sudah kedaluwarsa. Mulai lagi.'
  await page.route('**/api/v1/security/authenticator/verify', (route) =>
    route.fulfill({ status: 409, json: { error: { code: 'conflict', message } } }),
  )
  await page.getByLabel('Kata sandi', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Kode autentikator').fill(CODE)
  await button(page, 'Lanjut').click()
  await expect(page.getByRole('heading', { name: 'Scan kode ini' })).toBeVisible()
  await page.getByLabel('Kode autentikator').fill(CODE)
  await button(page, 'Pakai yang baru').click()
  await expect(page.getByRole('heading', { name: 'Pasang ulang autentikator' })).toBeVisible()
  await expect(problem(page)).toHaveText(message)
  await expect(page.getByLabel('Kata sandi', { exact: true })).toHaveValue('')
})
