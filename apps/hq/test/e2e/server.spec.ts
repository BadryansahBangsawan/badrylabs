/** Everything on the real API, session and database, as serve.ts made them. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { totp } from '../totp'
import { open } from './api'
import { expect, test } from './fixtures'
import { OWNER, readOwner } from './owner'

const BUILD = join(import.meta.dirname, '../../.cloudflare/output')
const NEXT_PASSWORD = 'kata-sandi-kedua-e2e'
const STEP_MS = 30_000
let lastStep = 0

/** A code that was not used yet: the server takes each one once. */
async function freshCode(page: Page) {
  const step = () => Math.floor(Date.now() / STEP_MS)
  if (step() <= lastStep) await page.waitForTimeout((lastStep + 1) * STEP_MS - Date.now() + 100)
  lastStep = step()
  return totp(readOwner().totpUri)
}

async function password(page: Page, value: string) {
  // Before React listens the form would be sent the plain way.
  await page.waitForLoadState('networkidle')
  await page.getByLabel('Email').fill(OWNER.email)
  await page.getByLabel('Kata sandi', { exact: true }).fill(value)
  await page.getByRole('button', { name: 'Masuk', exact: true }).click()
}

/** They show what another app has, and none is connected here. */
const BEHIND = ['/pengguna', '/pengumuman']
const SCREENS = ['/', '/?app=catatkerja', '/situs', '/riwayat', '/peringatan', '/pengaturan']

test('is a build without invented data', () => {
  const files = readdirSync(BUILD, { recursive: true, withFileTypes: true }).filter(
    (entry) => entry.isFile() && /\.(js|html|json|map)$/.test(entry.name),
  )
  expect(files.length).toBeGreaterThan(10)
  // One word of each file with samples: a business, a story, the authenticator key.
  const invented = /Laundry Kilat|Toko bangunan, 3 cabang|CONTOHKUNCI/
  const found = files.filter(({ parentPath, name }) =>
    invented.test(readFileSync(join(parentPath, name), 'utf8')),
  )
  expect(found.map(({ name }) => name)).toEqual([])
})

test('opens no screen without a session, and sends none of it', async ({ request }) => {
  for (const path of [...SCREENS, ...BEHIND]) {
    const answer = await request.get(path, { maxRedirects: 0 })
    expect(answer.status(), path).toBe(307)
    const { pathname, searchParams } = new URL(answer.headers().location ?? '', 'http://hq')
    expect(pathname).toBe('/masuk')
    expect(searchParams.get('ke')).toBe(path === '/' ? null : path)
    expect(await answer.text()).not.toMatch(/Menu utama|openAlerts/)
  }
})

test('walks from the sign-in to the way out', async ({ page, browser }) => {
  // Codes work once per half minute, and this needs two.
  test.setTimeout(120_000)
  const failed: string[] = []
  page.on('response', (answer) => {
    // An app that is not connected is no failure of hq.
    if (answer.status() === 503 && answer.url().includes('/api/v1/apps/')) return
    if (answer.status() >= 500) failed.push(`${answer.status()} ${answer.url()}`)
  })
  page.on('pageerror', (error) => failed.push(String(error)))

  // Refused, then in, and to where the owner was going.
  await page.goto('/situs')
  await expect(page).toHaveURL('/masuk?ke=%2Fsitus')
  await password(page, 'bukan-kata-sandinya')
  await expect(page.getByLabel('Kata sandi', { exact: true })).toHaveAccessibleDescription(
    'Email atau kata sandinya salah',
  )
  await password(page, OWNER.password)
  const code = page.getByRole('textbox', { name: 'Kode 6 angka' })
  await code.fill('000000')
  await page.getByRole('button', { name: 'Lanjut' }).click()
  await expect(code).toHaveAccessibleDescription('Kodenya salah atau sudah lewat')
  await code.fill(await freshCode(page))
  await page.getByRole('button', { name: 'Lanjut' }).click()
  await expect(page).toHaveURL('/situs')
  await page.goto('/masuk?ke=%2F%2Fevil.example')
  await expect(page).toHaveURL('/')

  // Every screen comes with its numbers from the server: the browser asks for nothing.
  const reads: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/api/v1/')) reads.push(request.url())
  })
  for (const path of SCREENS) {
    await open(page, path)
    await expect(page.getByText(/bisa dimuat|belum menjawab/)).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Peringatan, 1 terbuka' })).toBeVisible()
  }
  expect(reads).toEqual([])
  for (const path of BEHIND) {
    await open(page, path)
    await expect(page.getByText('CatatKerja belum disambungkan')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Peringatan, 1 terbuka' })).toBeVisible()
  }
  expect(reads.filter((url) => !url.includes('/api/v1/apps/'))).toEqual([])
  await open(page, '/')
  await expect(page.getByText(/Telegram terkirim \d\d\.\d\d · dicek lagi/)).toBeVisible()
  await expect(page.getByText('Kunci Cloudflare, GitHub, dan Play belum dipasang')).toBeVisible()

  // An app nobody measured yet says so in words, not with a dash as large as a number.
  await open(page, '/?app=pairdraw')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Belum ada angka')
  await expect(page.getByText('Bintang', { exact: true })).toHaveCount(0)

  // A period that does not exist is the usual one, not an error.
  await open(page, '/?days=999')
  await expect(page.getByText(/bisa dimuat|belum menjawab/)).toHaveCount(0)
  await expect(page.getByLabel('Rentang waktu')).toHaveValue('30')

  // A setting is there after a reload.
  await open(page, '/pengaturan')
  const mail = page.getByRole('switch').first()
  const was = await mail.isChecked()
  const saved = page.waitForResponse((answer) => answer.request().method() === 'PUT')
  await mail.click()
  expect((await saved).status()).toBe(200)
  await open(page, '/pengaturan')
  await expect(mail).toBeChecked({ checked: !was })

  // A second device comes in with a recovery code and is signed out from here.
  const other = await (await browser.newContext()).newPage()
  await other.goto('/riwayat')
  await password(other, OWNER.password)
  await other.getByRole('link', { name: 'Pakai kode pemulihan' }).click()
  await other
    .getByRole('textbox', { name: 'Salah satu kode yang kamu simpan' })
    .fill(readOwner().recoveryCodes[0] as string)
  await other.getByRole('button', { name: 'Lanjut' }).click()
  await expect(other).toHaveURL('/riwayat')
  await open(page, '/pengaturan')
  const devices = page.getByRole('button', { name: /^Perangkat yang masuk/ })
  await expect(devices).toContainText('2')
  await devices.click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: /^Keluarkan (?!semua)/ }).click()
  await dialog.getByRole('button', { name: 'Keluarkan perangkat' }).click()
  await expect(dialog.getByRole('listitem')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(devices).toContainText('1')

  // Its open tab says why it is out, and knows the way back.
  await other.getByRole('link', { name: 'Situs', exact: true }).click()
  await expect(other).toHaveURL(/\/masuk\?alasan=habis&ke=%2F(situs|riwayat)$/)
  await expect(other.getByText('Sesi kamu habis. Masuk lagi, ya.')).toBeVisible()
  await other.context().close()

  // The password, with a code that was not used yet.
  await page.getByRole('button', { name: /^Ganti kata sandi/ }).click()
  await page.getByLabel('Kata sandi sekarang', { exact: true }).fill(OWNER.password)
  await page.getByLabel('Kata sandi baru, minimal 12 karakter', { exact: true }).fill(NEXT_PASSWORD)
  await page.getByLabel('Kode autentikator').fill(await freshCode(page))
  await dialog.getByRole('button', { name: 'Ganti kata sandi' }).click()
  await expect(dialog).toHaveCount(0)
  await open(page, '/riwayat')
  await expect(page.getByText('Kata sandi diganti')).toBeVisible()
  await expect(page.getByText('Pengaturan disimpan')).toBeVisible()

  // The site goes live.
  await open(page, '/situs')
  await page.getByRole('button', { name: /^Terbitkan/ }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Terbitkan' }).click()
  const live = page.getByRole('dialog', { name: 'Versi 1 sudah tayang' })
  await live.getByRole('button', { name: 'Tutup' }).click()
  await expect(page.getByRole('button', { name: 'Versi 1 tayang' })).toBeVisible()

  // A story is answered, archived and deleted.
  await page.context().route('https://wa.me/**', (route) => route.fulfill({ body: 'wa' }))
  await page.getByRole('link', { name: /Toko Contoh/ }).click()
  const story = page.getByRole('dialog', { name: /Toko Contoh/ })
  const popup = page.waitForEvent('popup')
  await story.getByRole('link', { name: 'Jawab lewat WhatsApp' }).click()
  await (await popup).close()
  await story.getByRole('button', { name: 'Arsipkan' }).click()
  await expect(story).toBeHidden()
  await page.getByRole('link', { name: 'Arsip', exact: true }).click()
  await page.getByRole('link', { name: /Toko Contoh/ }).click()
  await story.getByRole('button', { name: 'Hapus cerita' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus cerita' }).click()
  await expect(page.getByText('Arsipnya masih kosong.')).toBeVisible()
  await open(page, '/riwayat')
  await expect(page.getByText('Cerita dihapus')).toBeVisible()

  // Out: the session is gone on the server too, not only in this browser.
  const session = await page.context().cookies()
  await open(page, '/pengaturan')
  await page.getByRole('button', { name: 'Keluar', exact: true }).click()
  await expect(page).toHaveURL('/masuk')
  await page.context().addCookies(session)
  await page.goto('/riwayat')
  await expect(page).toHaveURL('/masuk?ke=%2Friwayat&alasan=habis')
  expect(failed).toEqual([])
})
