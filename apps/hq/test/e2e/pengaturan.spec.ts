import { expect, test } from '@playwright/test'
import { open, serveApi } from './api'

test('shows everything with one request', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/pengaturan')
  const apps = page.getByRole('region', { name: 'Aplikasi' })
  await expect(apps).toContainText('Dicek 2 menit lalu')
  await expect(apps).toContainText('Rilis GitHub, dicek 1 jam lalu')
  await expect(page.getByRole('region', { name: 'Telegram' })).toContainText('Tersambung')
  await expect(page.getByText(/^Versi \d/)).toBeVisible()
  expect(api.reads).toEqual(['/api/v1/settings'])
})

test('saves a switch at once', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/pengaturan')
  const reviews = page.getByRole('switch', { name: 'Ulasan bintang 1–3' })
  await expect(reviews).not.toBeChecked()
  await reviews.click()
  await expect(reviews).toBeChecked()
  await expect.poll(() => api.changes).toHaveLength(1)
  expect(api.changes[0]).toMatchObject({
    call: 'PUT /api/v1/settings',
    body: { notifications: { lowReview: true, serverDown: true } },
  })
  expect(Object.keys(api.changes[0]?.body as object)).toEqual(['notifications', 'contacts'])
})

test('goes back and says so when saving fails, and keeps the other switch', async ({ page }) => {
  const api = await serveApi(page)
  api.waitMs = 400
  await open(page, '/pengaturan')
  const errors = page.getByRole('switch', { name: 'Error naik' })
  const quota = page.getByRole('switch', { name: 'Kuota di atas 80%' })
  api.down = true
  await errors.click()
  await expect.poll(() => api.changes).toHaveLength(1)
  api.down = false
  await quota.click()
  await expect(errors).not.toBeChecked()
  await expect(page.getByText('Nggak kesimpan. Server nggak menjawab. Coba lagi.')).toBeVisible()
  await expect(errors).toBeChecked()
  await expect(quota).not.toBeChecked()
  // The second save waited, so it does not carry the choice that failed.
  await expect.poll(() => api.changes).toHaveLength(2)
  expect(api.changes[1]?.body).toMatchObject({ notifications: { errorsUp: true, quota: false } })
})

test('does not pretend to save offline', async ({ page, context }) => {
  await serveApi(page)
  await open(page, '/pengaturan')
  await context.setOffline(true)
  await expect(page.getByText(/Offline, data \d\d\.\d\d/)).toBeVisible()
  await page.unrouteAll()
  const errors = page.getByRole('switch', { name: 'Error naik' })
  await errors.click()
  await expect(page.getByText(/Nggak kesimpan\. Kamu lagi offline/)).toBeVisible()
  await expect(errors).toBeChecked()
})

test('sets the quiet hours when a time is left', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/pengaturan')
  await page.getByLabel('Mulai').fill('21:30')
  await page.getByLabel('Selesai').focus()
  await expect(page.getByText('21.30 sampai 06.00 WIB')).toBeVisible()
  await expect.poll(() => api.changes).toHaveLength(1)
  expect(api.changes[0]?.body).toMatchObject({
    notifications: { quietHours: { from: '21:30', to: '06:00' } },
  })
  await page.getByLabel('Selesai').fill('21:30')
  await page.getByLabel('Selesai').blur()
  await expect(page.getByText('Jam mulai dan selesainya sama')).toBeVisible()
  expect(api.changes).toHaveLength(1)
  await page.getByRole('switch', { name: 'Jam tenang' }).click()
  await expect(page.getByLabel('Mulai')).toHaveCount(0)
  await expect.poll(() => api.changes).toHaveLength(2)
  expect(api.changes[1]?.body).toMatchObject({ notifications: { quietHours: null } })
})

test('changes a contact and says what is wrong with one', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/pengaturan')
  await page.getByRole('button', { name: /^WhatsApp/ }).click()
  const number = page.getByLabel('Nomor dengan kode negara')
  await number.fill('0812')
  await page.getByRole('button', { name: 'Simpan kontak' }).click()
  await expect(number).toHaveAccessibleDescription('Nomornya harus 8 sampai 15 angka')
  await expect(number).toHaveValue('0812')
  await number.fill('0812-3456-7890')
  await page.getByRole('button', { name: 'Simpan kontak' }).dblclick()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^WhatsApp/ })).toContainText('+6281234567890')
  expect(api.changes).toHaveLength(1)
  expect(api.changes[0]?.body).toMatchObject({ contacts: { whatsapp: '6281234567890' } })
})

test('signs out', async ({ page }) => {
  const api = await serveApi(page)
  await open(page, '/pengaturan')
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page).toHaveURL('/masuk')
  expect(api.changes.map(({ call }) => call)).toEqual(['POST /api/auth/sign-out'])
})

test('still offers the theme and the way out after an error', async ({ page }) => {
  const api = await serveApi(page)
  api.down = true
  await page.goto('/pengaturan')
  await expect(page.getByText('Data nggak bisa dimuat')).toBeVisible()
  await expect(page.getByRole('group', { name: 'Tampilan' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Keluar', exact: true })).toBeVisible()
  api.down = false
  await page.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(page.getByRole('switch', { name: 'Server mati' })).toBeChecked()
})
