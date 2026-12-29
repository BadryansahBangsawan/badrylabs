import type { Page } from '@playwright/test'
import { checkViews, code, dialog, hero, openAt, pressTwice, SIZES, serveControl } from './control'
import { expect, test } from './fixtures'

const TITLE = 'Server dirawat Minggu dini hari'
const BODY = 'Absen tetap tersimpan di HP.'

const title = (page: Page) => page.getByLabel('Judul', { exact: true })
const body = (page: Page) => page.getByLabel('Isi', { exact: true })
const sendTo = (page: Page, people: number) =>
  page.locator('main form').getByRole('button', { name: `Kirim ke ${people} orang` })

async function write(page: Page) {
  await title(page).fill(TITLE)
  await body(page).fill(BODY)
}

for (const width of SIZES) {
  test.describe(`at ${width}`, () => {
    test('sends once for two presses and forgets the draft', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, '/pengumuman?app=catatkerja')
      await expect(hero(page)).toHaveText('59 orang akan menerima')
      await write(page)
      await page.reload()
      await expect(title(page)).toHaveValue(TITLE)
      await expect(body(page)).toHaveValue(BODY)
      if (width > 1000) {
        await expect(page.getByRole('region', { name: 'Pratinjau' })).toContainText(TITLE)
      }
      await sendTo(page, 59).click()
      const ask = dialog(page, 'Kirim ke 59 orang?')
      await expect(ask).toContainText('kotak masuk CatatKerja')
      await expect(ask).not.toContainText(/notifikasi/i)
      control.waitMs = 100
      await code(page).fill('123456')
      await pressTwice(ask.getByRole('button', { name: 'Kirim ke 59 orang' }))
      await expect(page.getByText('Pengumuman terkirim ke 59 orang')).toBeVisible()
      expect(control.posts.map((post) => post.body)).toEqual([
        {
          action: { action: 'announcement.send', title: TITLE, body: BODY, audience: 'all' },
          totp: '123456',
        },
      ])
      await expect(title(page)).toHaveValue('')
      const earlier = page.getByRole('region', { name: 'Pengumuman sebelumnya' })
      await expect(earlier.getByRole('listitem').first()).toContainText(TITLE)
      expect(await page.evaluate(() => Object.keys(sessionStorage).join())).not.toContain(
        'pengumuman',
      )
      await page.reload()
      await expect(title(page)).toHaveValue('')
    })

    test('keeps the key of a lost answer, also in a new dialog after a reload', async ({
      page,
    }) => {
      const control = await serveControl(page)
      control.lose = 2
      await openAt(page, width, '/pengumuman?app=catatkerja')
      await write(page)
      await sendTo(page, 59).click()
      await code(page).fill('123456')
      await code(page).press('Enter')
      const unknown = dialog(page, 'Hasilnya belum diketahui')
      await unknown.getByRole('button', { name: 'Coba lagi' }).click()
      await expect.poll(() => control.posts.length).toBe(2)
      expect(control.posts[1]).toEqual(control.posts[0])
      await unknown.getByRole('button', { name: 'Tutup' }).click()

      await page.reload()
      await expect(title(page)).toHaveValue(TITLE)
      await sendTo(page, 59).click()
      await expect(dialog(page, 'Kirim ke 59 orang?')).toContainText('nggak terkirim dua kali')
      await code(page).fill('654321')
      await code(page).press('Enter')
      await expect(page.getByText('Pengumuman terkirim ke 59 orang')).toBeVisible()
      expect(new Set(control.posts.map(({ key }) => key)).size).toBe(1)
      // The app has it once.
      const earlier = page.getByRole('region', { name: 'Pengumuman sebelumnya' })
      await expect(earlier.getByText(TITLE)).toHaveCount(1)

      await title(page).fill('Yang lain')
      await body(page).fill('Isi lain')
      await sendTo(page, 59).click()
      await code(page).fill('111111')
      await code(page).press('Enter')
      await expect.poll(() => control.posts.length).toBe(4)
      expect(control.posts[3]?.key).not.toBe(control.posts[0]?.key)
    })

    test('goes to one business when it starts there', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, '/pengguna?app=catatkerja&lihat=usaha&buka=catatkerja.org_1')
      await dialog(page, 'Toko Sinar Pagi').getByRole('link', { name: 'Kirim pengumuman' }).click()
      await expect(hero(page)).toHaveText('6 orang akan menerima')
      await write(page)
      await sendTo(page, 6).click()
      await expect(dialog(page, 'Kirim ke 6 orang?')).toContainText('Toko Sinar Pagi')
      await code(page).fill('123456')
      await code(page).press('Enter')
      await expect(page.getByText('Pengumuman terkirim ke 6 orang')).toBeVisible()
      expect(control.posts[0]?.body).toMatchObject({ action: { organizationId: 'org_1' } })
      await page.goBack()
      await expect(page).toHaveURL(/\/pengguna/)
    })
  })
}

test('says what is missing or too long, and sends nothing', async ({ page }) => {
  const control = await serveControl(page)
  await openAt(page, 390, '/pengumuman?app=catatkerja')
  await sendTo(page, 59).click()
  await expect(title(page)).toHaveAccessibleDescription('Judulnya belum diisi')
  await expect(body(page)).toHaveAccessibleDescription('Isinya belum diisi')
  await title(page).fill('a'.repeat(83))
  await body(page).fill('b'.repeat(501))
  await expect(title(page)).toHaveAccessibleDescription(/Kepanjangan 3 huruf/)
  await expect(body(page)).toHaveAccessibleDescription(/Kepanjangan 1 huruf/)
  await sendTo(page, 59).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(control.posts).toHaveLength(0)
})

test('previews the entry of the inbox, not a notification', async ({ page }) => {
  await serveControl(page)
  await openAt(page, 1440, '/pengumuman?app=catatkerja')
  const preview = page.getByRole('region', { name: 'Pratinjau' })
  await expect(preview).toHaveText('JudulIsi pengumumanBaru saja')
  const empty = await preview.boundingBox()
  await title(page).fill('Server dirawat '.repeat(6).slice(0, 80))
  await body(page).fill('Absen tetap tersimpan di HP. '.repeat(18).slice(0, 500))
  // Like there: one line of the title, two of the text, and no clock.
  await expect(preview).not.toContainText(/\d\d[.:]\d\d/)
  const lines = await preview.locator('p').evaluateAll((all) =>
    all.map((line) => {
      const { lineHeight } = getComputedStyle(line)
      return Math.round(line.getBoundingClientRect().height / Number.parseFloat(lineHeight))
    }),
  )
  expect(lines).toEqual([1, 2, 1])
  expect(await preview.boundingBox()).toEqual(empty)
  await openAt(page, 390, '/pengumuman?app=catatkerja')
  await expect(preview).toBeHidden()
})

test('counts the audience that is chosen', async ({ page }) => {
  const control = await serveControl(page)
  await openAt(page, 390, '/pengumuman?app=catatkerja')
  await page.getByRole('link', { name: 'Admin', exact: true }).click()
  await expect(page).toHaveURL(/untuk=admin/)
  await expect(hero(page)).toHaveText('1 orang akan menerima')
  expect(control.reads.at(-1)).toContain('audience=admin')
})

test('marks an earlier one whose result nobody knows', async ({ page }) => {
  const control = await serveControl(page)
  control.app.note('Yang menggantung', 'pending', null)
  await openAt(page, 1440, '/pengumuman?app=catatkerja')
  const earlier = page.getByRole('region', { name: 'Pengumuman sebelumnya' })
  await expect(earlier.getByRole('listitem').first()).toContainText('hasilnya belum diketahui')
})

test('says that CatatSaldo has no inbox, without a form', async ({ page }) => {
  const control = await serveControl(page)
  await openAt(page, 390, '/pengumuman?app=catatsaldo')
  await expect(page.getByText('CatatSaldo belum bisa menerima pengumuman')).toBeVisible()
  await expect(page.locator('main form')).toHaveCount(0)
  expect(control.posts).toEqual([])
})

checkViews('panjang', [
  ['form', '/pengumuman?app=catatkerja'],
  ['one business', '/pengumuman?app=catatkerja&usaha=org_1'],
  ['no inbox', '/pengumuman?app=catatsaldo'],
])
