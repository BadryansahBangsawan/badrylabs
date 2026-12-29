import { expect, test } from '@playwright/test'
import { open, serveApi } from './api'

test('shows what is open and what is over, with one request', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/peringatan')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^3 perlu dilihat$/)
  await expect(page.getByRole('link', { name: /^Build gagal/ })).toContainText(
    'CatatKerja · 40 menit lalu',
  )
  await expect(page.getByRole('region', { name: 'Sudah beres' })).toContainText(/mati 6 menit/)
  expect(api.reads).toEqual(['/api/v1/alerts'])
})

test('counts at the bell what the screen lists', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveApi(page, 'mati')
  await open(page, '/peringatan')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('4')
  await expect(page.getByRole('link', { name: 'Peringatan, 4 terbuka' })).toBeVisible()
})

test('is calm when nothing is open', async ({ page }) => {
  await serveApi(page, 'tenang')
  await open(page, '/peringatan')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Semua aman')
  await expect(page.getByRole('region', { name: 'Sudah beres' })).toBeVisible()
})

test('opens from the bell on a phone and goes back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await serveApi(page)
  await open(page, '/?app=catatkerja')
  await page.getByRole('link', { name: 'Peringatan, 3 terbuka' }).click()
  await expect(page).toHaveURL('/peringatan?app=catatkerja')
  await page.getByRole('link', { name: 'Kembali' }).click()
  await expect(page).toHaveURL('/?app=catatkerja')
})

test('opens under the bell on a laptop, by keyboard too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveApi(page)
  await open(page, '/')
  const bell = page.getByRole('link', { name: 'Peringatan, 3 terbuka' })
  const panel = page.getByRole('dialog', { name: 'Peringatan' })
  await bell.focus()
  await page.keyboard.press('Enter')
  await expect(panel.getByRole('heading')).toHaveText('3 perlu dilihat')
  await expect(page).toHaveURL('/')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(bell).toBeFocused()

  await bell.click()
  await page.mouse.click(1420, 20)
  await expect(panel).toHaveCount(0)

  await bell.click()
  await panel.getByRole('link', { name: '3 perlu dilihat' }).click()
  await expect(page).toHaveURL('/peringatan')
  await expect(panel).toHaveCount(0)
})

test('follows the app switcher', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveApi(page)
  await open(page, '/peringatan')
  await page.getByRole('link', { name: 'CatatSaldo', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('CatatSaldo aman')
})

test('comes back with Coba lagi, and says when it is offline', async ({ page, context }) => {
  const api = await serveApi(page)
  api.down = true
  await page.goto('/peringatan')
  await expect(page.getByText('Data nggak bisa dimuat')).toBeVisible()
  api.down = false
  await page.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('3')
  await context.setOffline(true)
  await expect(page.getByText(/Offline, data \d\d\.\d\d/)).toBeVisible()
})
