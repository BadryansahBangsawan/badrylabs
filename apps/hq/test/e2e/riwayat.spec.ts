import type { Page } from '@playwright/test'
import { open, serveApi } from './api'
import { expect, test } from './fixtures'

const filter = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Saring riwayat' }).getByRole('link', { name })
const rows = (page: Page) => page.locator('main section li')

test('lists the changes under their day, with one request', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/riwayat')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('24 perubahan bulan ini')
  await expect(page.getByRole('region', { name: 'Kemarin' })).toContainText(
    'Pengumuman terkirim ke 58 orang',
  )
  await expect(rows(page).filter({ hasText: 'Laundry Kilat dibekukan' })).toContainText(
    'Kamu · CatatKerja',
  )
  expect(api.reads).toEqual(['/api/v1/history?page=1&pageSize=20'])
})

test('filters in the address, together with the app', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const api = await serveApi(page)
  await open(page, '/riwayat')
  await filter(page, 'Otomatis').click()
  await expect(page).toHaveURL('/riwayat?oleh=otomatis')
  await expect(filter(page, 'Otomatis')).toHaveAttribute('aria-current', 'page')
  await expect(filter(page, 'Semua')).not.toHaveAttribute('aria-current')
  await expect(page.getByText('Laundry Kilat dibekukan')).toHaveCount(0)
  await page.getByRole('link', { name: 'CatatKerja', exact: true }).click()
  await expect(page).toHaveURL(/\/riwayat\?(?=.*app=catatkerja)(?=.*oleh=otomatis)/)
  await expect.poll(() => api.reads.at(-1)).toContain('app=catatkerja&actor=system')
  await page.goBack()
  await page.goBack()
  await expect(page).toHaveURL('/riwayat')
  await expect(page.getByText('Laundry Kilat dibekukan')).toBeVisible()
})

test('leaves its own filter behind when another screen opens', async ({ page }) => {
  await serveApi(page)
  await open(page, '/riwayat?app=catatkerja&oleh=kamu')
  await page.getByRole('link', { name: 'Aktivitas' }).click()
  await expect(page).toHaveURL('/?app=catatkerja')
})

test('brings more on scrolling, every row once, and stops at the end', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/riwayat')
  for (let step = 0; step < 6; step++) {
    await page.mouse.wheel(0, 5000)
    await page.waitForTimeout(100)
  }
  await expect(rows(page)).toHaveCount(47)
  await expect(page.getByRole('status', { name: 'Memuat lanjutannya' })).toHaveCount(0)
  expect(api.reads).toHaveLength(3)
})

test('keeps the list when the next page fails, and tries again', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/riwayat')
  api.down = true
  await page.mouse.wheel(0, 5000)
  await expect(page.getByText('Lanjutannya nggak bisa dimuat')).toBeVisible()
  await expect(rows(page)).toHaveCount(20)
  api.down = false
  await page.getByRole('button', { name: 'Coba lagi' }).click()
  await expect.poll(() => rows(page).count()).toBeGreaterThan(20)
})

test('tells an empty history from a filter that finds nothing', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/riwayat?app=awet&oleh=kamu')
  await expect(page.getByText('Belum ada perubahan dari kamu di Awet')).toBeVisible()
  await page.getByRole('link', { name: 'Lihat semua' }).click()
  await expect(page).toHaveURL('/riwayat')
  await expect(rows(page).first()).toBeVisible()
  api.day = 'pertama'
  await open(page, '/riwayat')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Belum ada perubahan')
})

test('comes back with Coba lagi, and says when it is offline', async ({ page, context }) => {
  const api = await serveApi(page)
  api.down = true
  await page.goto('/riwayat')
  await expect(page.getByText('Data nggak bisa dimuat')).toBeVisible()
  api.down = false
  await page.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('24')
  await context.setOffline(true)
  await expect(page.getByText(/Offline, data \d\d\.\d\d/)).toBeVisible()
})
