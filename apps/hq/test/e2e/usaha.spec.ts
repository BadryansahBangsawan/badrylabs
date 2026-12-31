import {
  checkViews,
  code,
  dialog,
  expectNobodyStored,
  hero,
  openAt,
  pressTwice,
  refusal,
  row,
  SIZES,
  serveControl,
} from './control'
import { expect, test } from './fixtures'

const LIST = '/pengguna?app=catatkerja&lihat=usaha'
const SHOP = 'Toko Sinar Pagi'

for (const width of SIZES) {
  test.describe(`at ${width}`, () => {
    test('lists the businesses, filters and pages them in the address', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, LIST)
      await expect(hero(page)).toHaveText('35 usaha')
      await expect(page.locator('main [data-row]')).toHaveCount(20)
      expect(control.reads).toHaveLength(1)

      const filters = page.getByRole('navigation', { name: 'Saring usaha' })
      await filters.getByRole('link', { name: 'eku' }).click()
      await expect(page).toHaveURL(/saring=beku/)
      await expect(page.locator('main [data-row]')).toHaveCount(1)
      await expect(row(page, 'Laundry Kilat')).toBeVisible()
      await page.goBack()

      await page.getByRole('link', { name: 'Halaman berikutnya' }).click()
      await expect(page).toHaveURL(/hal=2/)
      await expect(page.getByText('21–35 dari 35')).toBeVisible()
      await page.reload()
      await expect(page.getByText('21–35 dari 35')).toBeVisible()
    })

    test('opens a business by address, and Back and Escape give the list back', async ({
      page,
    }) => {
      await serveControl(page)
      await openAt(page, width, LIST)
      await row(page, SHOP).click()
      const panel = dialog(page, SHOP)
      await expect(panel).toContainText('Karyawan6')
      await expect(page).toHaveURL(/buka=catatkerja\.org_1/)
      await page.goBack()
      await expect(panel).toHaveCount(0)

      await row(page, SHOP).press('Enter')
      await expect(panel).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
      await expect(row(page, SHOP)).toBeFocused()
      await expect(page).not.toHaveURL(/buka/)

      await row(page, SHOP).click()
      await page.reload()
      await expect(panel).toContainText('Karyawan6')
    })

    test('opens the people of a business', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, `${LIST}&buka=catatkerja.org_1`)
      await dialog(page, SHOP).getByRole('link', { name: 'Lihat 6 karyawan' }).click()
      await expect(page).toHaveURL(/usaha=org_1/)
      await expect(hero(page)).toHaveText(`6 orang di ${SHOP}`)
      expect(control.reads.at(-1)).toContain('organizationId=org_1')
      await page.getByRole('link', { name: `Semua pengguna, bukan cuma ${SHOP}` }).click()
      await expect(hero(page)).toHaveText('59 pengguna')
    })

    test('freezes once for two presses, and list and panel show it', async ({ page }) => {
      const control = await serveControl(page)
      control.waitMs = 1000
      await openAt(page, width, `${LIST}&buka=catatkerja.org_1`)
      await dialog(page, SHOP).getByRole('button', { name: 'Bekukan usaha' }).click()
      const ask = dialog(page, `Bekukan ${SHOP}?`)
      await expect(ask).toContainText('6 karyawan nggak bisa masuk')
      // Escape takes one step back, not two.
      await page.keyboard.press('Escape')
      await expect(ask).toHaveCount(0)
      await dialog(page, SHOP).getByRole('button', { name: 'Bekukan usaha' }).click()
      await ask.getByLabel('Ketik nama usahanya').fill(SHOP)
      await code(page).fill('123456')
      await pressTwice(ask.getByRole('button', { name: 'Bekukan usaha' }))
      await expect(ask.getByRole('button', { name: 'Lagi dibekukan…' })).toBeVisible()
      // Locked while it runs.
      await page.keyboard.press('Escape')
      await expect(ask).toBeVisible()
      await expect(ask).toHaveCount(0)

      const panel = dialog(page, SHOP)
      await expect(panel.getByText('Usahanya dibekukan')).toBeVisible()
      await expect(panel.getByRole('button', { name: 'Aktifkan usaha' })).toBeVisible()
      await expect(panel.getByRole('heading', { name: SHOP })).toBeFocused()
      expect(control.posts).toEqual([
        {
          path: '/api/v1/apps/catatkerja/actions',
          key: expect.stringMatching(/^[\w-]{36}$/),
          body: {
            action: { action: 'organization.freeze', organizationId: 'org_1' },
            totp: '123456',
            confirmName: SHOP,
          },
        },
      ])
      await panel.getByRole('button', { name: width < 768 ? 'Kembali' : 'Tutup' }).click()
      await expect(row(page, SHOP).getByText('Dibekukan').filter({ visible: true })).toBeVisible()
    })

    test('activates a frozen business, without a name to type', async ({ page }) => {
      const control = await serveControl(page)
      control.waitMs = 100
      await openAt(page, width, `${LIST}&buka=catatkerja.org_6`)
      const panel = dialog(page, 'Laundry Kilat')
      await expect(panel.getByRole('link', { name: 'Kirim pengumuman' })).toHaveCount(0)
      await panel.getByRole('button', { name: 'Aktifkan usaha' }).click()
      const ask = dialog(page, 'Aktifkan Laundry Kilat?')
      await expect(ask.getByLabel('Ketik nama usahanya')).toHaveCount(0)
      await code(page).fill('123456')
      await pressTwice(ask.getByRole('button', { name: 'Aktifkan usaha' }))
      await expect(panel.getByText('Usahanya aktif lagi')).toBeVisible()
      expect(control.posts).toHaveLength(1)
    })

    test('changes the limits once, and the panel shows the new ones', async ({ page }) => {
      const control = await serveControl(page)
      control.waitMs = 100
      await openAt(page, width, `${LIST}&buka=catatkerja.org_1`)
      const panel = dialog(page, SHOP)
      await expect(panel).toContainText('Karyawan6 dari 10')
      await panel.getByRole('button', { name: 'Ubah batas' }).click()
      const ask = dialog(page, `Ubah batas ${SHOP}`)
      const employees = ask.getByLabel('Paling banyak karyawan')
      await expect(employees).toHaveValue('10')
      await employees.fill('0')
      await code(page).fill('123456')
      await ask.getByRole('button', { name: 'Ubah batas' }).click()
      await expect(ask.getByText('Isi angka 1 sampai 100.000')).toBeVisible()
      expect(control.posts).toHaveLength(0)
      await employees.fill('25 orang')
      await expect(employees).toHaveValue('25')
      await ask.getByLabel('Paling banyak cabang').fill('3')
      await pressTwice(ask.getByRole('button', { name: 'Ubah batas' }))
      await expect(panel.getByText('Batasnya sudah diubah')).toBeVisible()
      await expect(panel).toContainText('Karyawan6 dari 25')
      await expect(panel.getByRole('button', { name: 'Ubah batas' })).toBeFocused()
      expect(control.posts).toHaveLength(1)
      expect(control.posts[0]).toMatchObject({
        body: {
          action: {
            action: 'organization.setLimits',
            organizationId: 'org_1',
            employeeLimit: 25,
            branchLimit: 3,
          },
          totp: '123456',
        },
      })
    })

    // hq answers 409 to a key it has seen with other limits, however often it is asked.
    test('sends other limits after a lost answer under a key of their own', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, `${LIST}&buka=catatkerja.org_1`)
      await dialog(page, SHOP).getByRole('button', { name: 'Ubah batas' }).click()
      const ask = dialog(page, `Ubah batas ${SHOP}`)
      await ask.getByLabel('Paling banyak karyawan').fill('25')
      await code(page).fill('123456')
      control.refuse = refusal(503, 'app_unavailable', 'CatatKerja nggak menjawab.')
      await ask.getByRole('button', { name: 'Ubah batas' }).click()
      const unknown = dialog(page, 'Hasilnya belum diketahui')
      await expect(unknown).toBeVisible()
      control.refuse = refusal(403, 'totp_required', 'Kodenya salah.', 'totp')
      await unknown.getByRole('button', { name: 'Coba lagi' }).click()
      await expect(ask.getByText('Kodenya salah atau sudah dipakai.')).toBeVisible()
      control.refuse = null
      await ask.getByLabel('Paling banyak karyawan').fill('30')
      await code(page).fill('654321')
      await ask.getByRole('button', { name: 'Ubah batas' }).click()
      await expect(dialog(page, SHOP).getByText('Batasnya sudah diubah')).toBeVisible()
      const keys = control.posts.map(({ key }) => key)
      expect(keys).toHaveLength(3)
      expect(keys[1]).toBe(keys[0])
      expect(keys[2]).not.toBe(keys[0])
    })

    test('asks to freeze before deleting, and deletes a frozen business once', async ({ page }) => {
      const control = await serveControl(page)
      control.waitMs = 100
      await openAt(page, width, `${LIST}&buka=catatkerja.org_1`)
      await dialog(page, SHOP).getByRole('button', { name: 'Hapus usaha' }).click()
      const first = dialog(page, `Bekukan ${SHOP} dulu`)
      await first.getByRole('button', { name: 'Bekukan usaha' }).click()
      await expect(dialog(page, `Bekukan ${SHOP}?`)).toBeVisible()
      await page.getByRole('button', { name: 'Batal' }).click()
      expect(control.posts).toHaveLength(0)

      await openAt(page, width, `${LIST}&buka=catatkerja.org_6`)
      await dialog(page, 'Laundry Kilat').getByRole('button', { name: 'Hapus usaha' }).click()
      const ask = dialog(page, 'Hapus Laundry Kilat?')
      await ask.getByLabel('Ketik nama usahanya').fill('Laundry Kilat')
      await code(page).fill('123456')
      await pressTwice(ask.getByRole('button', { name: 'Hapus usaha' }))
      await expect(page.getByText('Laundry Kilat dihapus')).toBeVisible()
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(hero(page)).toHaveText('34 usaha')
      await expect(row(page, 'Laundry Kilat')).toHaveCount(0)
      expect(control.posts).toHaveLength(1)
    })

    test('retries a lost answer with the same key and the same body', async ({ page }) => {
      const control = await serveControl(page)
      control.lose = 2
      await openAt(page, width, `${LIST}&buka=catatkerja.org_1`)
      await dialog(page, SHOP).getByRole('button', { name: 'Bekukan usaha' }).click()
      await page.getByLabel('Ketik nama usahanya').fill(SHOP)
      await code(page).fill('123456')
      await code(page).press('Enter')
      const unknown = dialog(page, 'Hasilnya belum diketahui')
      await expect(unknown).toContainText('CatatKerja nggak menjawab')
      await unknown.getByRole('button', { name: 'Coba lagi' }).click()
      await expect.poll(() => control.posts.length).toBe(2)
      await expect(unknown.getByRole('button', { name: 'Coba lagi' })).toBeVisible()
      await unknown.getByRole('button', { name: 'Coba lagi' }).click()
      await expect(dialog(page, SHOP).getByText('Usahanya dibekukan')).toBeVisible()
      const [one, two, three] = control.posts
      expect(one?.key).toBeTruthy()
      expect(two).toEqual(one)
      expect(three).toEqual(one)
    })

    test('says what is wrong at the field: the name, then the code', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, `${LIST}&buka=catatkerja.org_1`)
      await dialog(page, SHOP).getByRole('button', { name: 'Bekukan usaha' }).click()
      const name = page.getByLabel('Ketik nama usahanya')
      await name.fill('Toko Sinar')
      await code(page).fill('000000')
      await code(page).press('Enter')
      await expect(name).toHaveAccessibleDescription('Belum sama dengan namanya')
      expect(control.posts).toHaveLength(0)

      await name.fill(SHOP)
      await code(page).press('Enter')
      await expect(code(page)).toHaveAccessibleDescription(/Kodenya salah atau sudah dipakai/)
      await expect(code(page)).toHaveValue('')

      // The app knows the business under another name by now.
      control.refuse = refusal(400, 'invalid_request', 'Beda.', 'confirmName')
      await code(page).fill('123456')
      await code(page).press('Enter')
      await expect(name).toHaveAccessibleDescription(/sekarang beda/)

      await code(page).fill('654321')
      await code(page).press('Enter')
      await expect(dialog(page, SHOP).getByText('Usahanya dibekukan')).toBeVisible()
      expect(new Set(control.posts.map(({ key }) => key)).size).toBe(1)
    })
  })
}

for (const [status, errorCode, words] of [
  [404, 'not_found', 'Sudah nggak ada di CatatKerja'],
  [409, 'conflict', 'Usahanya masih aktif. Bekukan dulu, baru bisa dihapus.'],
  [422, 'invalid_request', 'Perbarui servernya dulu'],
] as const) {
  test(`says what to do after a ${status}`, async ({ page }) => {
    const control = await serveControl(page)
    control.refuse = refusal(status, errorCode)
    await openAt(page, 390, `${LIST}&buka=catatkerja.org_6`)
    await dialog(page, 'Laundry Kilat').getByRole('button', { name: 'Hapus usaha' }).click()
    await page.getByLabel('Ketik nama usahanya').fill('Laundry Kilat')
    await code(page).fill('123456')
    await code(page).press('Enter')
    const no = dialog(page, 'Nggak bisa dijalankan')
    await expect(no).toContainText(words)
    await no.getByRole('button', { name: 'Tutup' }).click()
    await expect(no).toHaveCount(0)
  })
}

test('says that a request which still runs has no result yet', async ({ page }) => {
  const control = await serveControl(page)
  control.refuse = refusal(409, 'conflict', 'Masih jalan.', 'Idempotency-Key')
  await openAt(page, 390, `${LIST}&buka=catatkerja.org_6`)
  await dialog(page, 'Laundry Kilat').getByRole('button', { name: 'Aktifkan usaha' }).click()
  await code(page).fill('123456')
  await code(page).press('Enter')
  await expect(dialog(page, 'Hasilnya belum diketahui')).toBeVisible()
})

test('sends nothing while offline and keeps what was typed', async ({ page, context }) => {
  const control = await serveControl(page)
  await openAt(page, 390, `${LIST}&buka=catatkerja.org_1`)
  await dialog(page, SHOP).getByRole('button', { name: 'Bekukan usaha' }).click()
  await page.getByLabel('Ketik nama usahanya').fill(SHOP)
  await code(page).fill('123456')
  await context.setOffline(true)
  await code(page).press('Enter')
  await expect(dialog(page, `Bekukan ${SHOP}?`)).toContainText('Kamu lagi offline')
  await expect(page.getByLabel('Ketik nama usahanya')).toHaveValue(SHOP)
  expect(control.posts).toHaveLength(0)
  await context.setOffline(false)
  await code(page).press('Enter')
  await expect(dialog(page, SHOP).getByText('Usahanya dibekukan')).toBeVisible()
  await expectNobodyStored(page, SHOP, 'Rina')
})

checkViews('panjang', [
  ['list', LIST],
  ['panel', `${LIST}&buka=catatkerja.org_1`],
  ['freeze', `${LIST}&buka=catatkerja.org_1`, 'Bekukan usaha'],
  ['nothing found', `${LIST}&cari=zzz`],
])
