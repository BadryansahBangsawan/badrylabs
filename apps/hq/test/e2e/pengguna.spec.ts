import type { Page } from '@playwright/test'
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

const LIST = '/pengguna?app=catatkerja'
const search = (page: Page) => page.getByRole('textbox', { name: 'Cari nama atau email' })

/** Every action on an account, with who it is tried on. */
const ACTIONS = [
  ['catatkerja', 'usr_1', 'Rina Lestari', 'Keluarkan dari semua perangkat', 'account.signOut'],
  ['catatkerja', 'usr_1', 'Rina Lestari', 'Kirim tautan ganti sandi', 'account.sendPasswordReset'],
  ['catatkerja', 'usr_1', 'Rina Lestari', 'Nonaktifkan akun', 'account.disable', true],
  ['catatkerja', 'usr_54', null, 'Aktifkan akun', 'account.enable'],
  ['catatkerja', 'usr_58', null, 'Hapus akun', 'account.delete', true],
  ['catatsaldo', 'sal_1', 'Maya Contoh', 'Keluarkan dari semua perangkat', 'account.signOut'],
  ['catatsaldo', 'sal_1', 'Maya Contoh', 'Nonaktifkan akun', 'account.disable', true],
  ['catatsaldo', 'sal_1', 'Maya Contoh', 'Hapus akun', 'account.delete', true],
] as const

for (const width of SIZES) {
  test.describe(`at ${width}`, () => {
    test('lists the people, filters them and keeps it all in the address', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, LIST)
      await expect(hero(page)).toHaveText('59 pengguna')
      expect(control.reads).toHaveLength(1)
      const filters = page.getByRole('navigation', { name: 'Saring pengguna' })
      await filters.getByRole('link', { name: 'Nonaktif 2' }).click()
      await expect(hero(page)).toHaveText('2 pengguna nonaktif')
      await search(page).fill('zzz')
      await expect(page.getByText('Hapus pencarian').last()).toBeVisible()
      await page.reload()
      await expect(search(page)).toHaveValue('zzz')
      await expect(page).toHaveURL(/(?=.*app=catatkerja)(?=.*saring=nonaktif)(?=.*cari=zzz)/)
      await page.getByRole('link', { name: 'Hapus pencarian' }).click()
      await expect(hero(page)).toHaveText('59 pengguna')
      await expect(search(page)).toHaveValue('')
    })

    test('searches once the typing pauses, and an older answer never wins', async ({ page }) => {
      const control = await serveControl(page)
      await openAt(page, width, LIST)
      await expect(row(page, 'Rina Lestari')).toBeVisible()
      let letGo = () => {}
      const until = new Promise<void>((resolve) => {
        letGo = resolve
      })
      control.hold = { match: /q=rina(&|$)/, until }
      await search(page).pressSequentially('rina', { delay: 40 })
      await expect.poll(() => control.reads.length).toBe(2)
      await search(page).fill('andi')
      await expect(row(page, 'Andi Wijaya')).toBeVisible()
      await expect(hero(page)).toHaveText('1 pengguna cocok')
      letGo()
      await page.waitForTimeout(200)
      await expect(row(page, 'Andi Wijaya')).toBeVisible()
      await expect(row(page, 'Rina Lestari')).toHaveCount(0)
      expect(control.reads.map((read) => new URLSearchParams(read.split('?')[1]).get('q'))).toEqual(
        [null, 'rina', 'andi'],
      )
      // Out of the storage, also when it was searched for.
      await expectNobodyStored(page, 'andi', 'rina', 'Andi', 'contoh.id')
    })

    test('turns a page back to its first row, and nothing jumps', async ({ page }) => {
      const control = await serveControl(page)
      // 41 people: the last page has one row.
      const answer = control.app.answer.bind(control.app)
      control.app.answer = (method, path, body) => {
        const said = answer(method, path, body)
        if (!said || !('items' in said.json) || !path.includes('/accounts')) return said
        const { items, page, ...rest } = said.json as { items: object[]; page: number }
        const kept = page < 3 ? items : items.slice(0, 1)
        return { ...said, json: { ...rest, page, items: kept, total: 41 } }
      }
      await openAt(page, width, LIST)
      const rows = page.locator('main [data-row]')
      const next = page.getByRole('link', { name: 'Halaman berikutnya' })
      const place = () =>
        page.evaluate(() => ({
          list: Math.round(
            document.querySelector('main ul:has([data-row])')?.getBoundingClientRect().top ?? -1,
          ),
          height: document.documentElement.scrollHeight,
        }))
      await expect(rows).toHaveCount(20)
      for (const [range, count] of [
        ['21–40 dari 41', 20],
        ['41–41 dari 41', 1],
      ] as const) {
        const { height } = await place()
        let letGo = () => {}
        const until = new Promise<void>((resolve) => {
          letGo = resolve
        })
        control.hold = { match: /page=[23]/, until }
        await next.click()
        // The old rows stay, dimmed, until the new ones are here.
        await expect(page.locator('main .opacity-60')).toBeVisible()
        await expect(rows).toHaveCount(20)
        const waiting = await place()
        expect(waiting.height).toBeGreaterThanOrEqual(height)
        expect(waiting.list).toBe(16)
        letGo()
        await expect(page.getByText(range)).toBeVisible()
        await expect(rows).toHaveCount(count)
        expect((await place()).list).toBe(16)
      }
      await expect(next).toHaveCount(0)
      // The keyboard goes on from the first row, too.
      await page.keyboard.press('Tab')
      await expect(rows.first()).toBeFocused()
      await page.getByRole('link', { name: 'Halaman sebelumnya' }).click()
      await expect(page.getByText('21–40 dari 41')).toBeVisible()
      expect((await place()).list).toBe(16)
    })

    for (const [app, id, known, label, action, typed] of ACTIONS) {
      test(`${action} on ${app} runs once for two presses`, async ({ page }) => {
        const control = await serveControl(page)
        control.waitMs = 100
        await openAt(page, width, `/pengguna?app=${app}&buka=${app}.${id}`)
        const heading = page.getByRole('dialog').getByRole('heading', { level: 3 })
        const name = known ?? ((await heading.textContent()) as string)
        await dialog(page, name).getByRole('button', { name: label }).click()
        const ask = page
          .getByRole('dialog')
          .filter({ has: code(page) })
          .last()
        if (typed) await ask.getByLabel('Ketik namanya').fill(name)
        await code(page).fill('123456')
        await pressTwice(ask.getByRole('button', { name: label }))
        await expect(code(page)).toHaveCount(0)
        expect(control.posts).toHaveLength(1)
        expect(control.posts[0]?.body).toEqual({
          action: { action, accountId: id },
          totp: '123456',
          ...(typed && { confirmName: name }),
        })
        if (action === 'account.delete') {
          await expect(page.getByRole('dialog')).toHaveCount(0)
          await expect(page.getByText(`Akun ${name} dihapus`)).toBeVisible()
        } else {
          await expect(dialog(page, name).getByRole('status')).not.toBeEmpty()
        }
        if (action === 'account.disable') {
          await expect(
            dialog(page, name).getByRole('button', { name: 'Aktifkan akun', exact: true }),
          ).toBeVisible()
        }
      })
    }

    test('shows both apps side by side, and one that fails leaves the other', async ({ page }) => {
      const control = await serveControl(page)
      control.silent = {
        app: 'catatsaldo',
        answer: refusal(503, 'app_unavailable', 'CatatSaldo belum disambungkan.'),
      }
      await openAt(page, width, '/pengguna')
      await expect(row(page, 'Rina Lestari')).toBeVisible()
      await expect(hero(page)).toHaveText('59 pengguna')
      const saver = page.getByRole('region', { name: 'CatatSaldo' })
      await expect(saver).toContainText('CatatSaldo belum disambungkan')
      control.silent = null
      await saver.getByRole('button', { name: 'Coba lagi' }).click()
      await expect(row(page, 'Maya Contoh')).toBeVisible()
      await expect(hero(page)).toHaveText('60 pengguna')
      // Five of each app; the rest is behind "Lihat semua".
      await expect(page.locator('main [data-row]')).toHaveCount(6)
    })
  })
}

test('offers only what CatatSaldo has', async ({ page }) => {
  await serveControl(page)
  await openAt(page, 1440, '/pengguna?app=catatsaldo&lihat=usaha&buka=catatsaldo.sal_1')
  const panel = dialog(page, 'Maya Contoh')
  await expect(panel.locator('ul').getByRole('button')).toHaveText([
    'Keluarkan dari semua perangkat',
    'Nonaktifkan akun',
    'Hapus akun',
  ])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('link', { name: 'Usaha', exact: true })).toHaveCount(0)
})

for (const [app, name] of [
  ['pairdraw', 'Pairdraw'],
  ['awet', 'Awet'],
  ['catatberkas', 'CatatBerkas'],
]) {
  test(`says that ${name} has no accounts, without asking anybody`, async ({ page }) => {
    const control = await serveControl(page)
    await openAt(page, 390, `/pengguna?app=${app}`)
    await expect(page.getByText(`${name} nggak punya akun`)).toBeVisible()
    expect(control.reads).toEqual([])
  })
}

test('tells first use, no answer and not connected apart', async ({ page }) => {
  const control = await serveControl(page, 'pertama')
  await openAt(page, 390, LIST)
  await expect(page.getByText('Belum ada pengguna')).toBeVisible()
  control.silent = {
    app: 'catatkerja',
    answer: refusal(503, 'app_unavailable', 'CatatKerja belum disambungkan.'),
  }
  await openAt(page, 390, LIST)
  await expect(page.getByRole('heading', { name: 'CatatKerja belum disambungkan' })).toBeVisible()
  // Both silent: each one is named.
  const serve = control.app.answer.bind(control.app)
  control.app.answer = (method, path, body) =>
    path.includes('/catatsaldo/')
      ? refusal(503, 'app_unavailable', 'CatatSaldo belum bisa dihubungi.')
      : serve(method, path, body)
  await openAt(page, 390, '/pengguna')
  await expect(page.getByRole('heading', { name: 'CatatKerja belum disambungkan' })).toBeVisible()
  await expect(page.getByText(/CatatSaldo belum bisa dihubungi\. Daftarnya/)).toBeVisible()
  control.silent.answer = refusal(500, 'internal')
  await openAt(page, 390, LIST)
  await expect(page.getByText('Data nggak bisa dimuat')).toBeVisible()
  control.silent = null
  await page.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(page.getByText('Belum ada pengguna')).toBeVisible()
})

test('keeps the rows while offline and says so', async ({ page, context }) => {
  await serveControl(page)
  await openAt(page, 390, LIST)
  await expect(row(page, 'Rina Lestari')).toBeVisible()
  await context.setOffline(true)
  await expect(page.locator('main')).toContainText(/offline/i)
  await expect(row(page, 'Rina Lestari')).toBeVisible()
  await context.setOffline(false)
})

test('walks through 1.200 people a page at a time', async ({ page }) => {
  const control = await serveControl(page, 'panjang')
  await openAt(page, 390, `${LIST}&hal=60`)
  await expect(page.getByText('1.181–1.200 dari 1.200')).toBeVisible()
  await expect(page.locator('main [data-row]')).toHaveCount(20)
  await expect(page.getByRole('link', { name: 'Halaman berikutnya' })).toHaveCount(0)
  expect(control.reads).toHaveLength(1)
})

test('says that a person who is gone cannot be found', async ({ page }) => {
  await serveControl(page)
  await openAt(page, 390, `${LIST}&buka=catatkerja.usr_999`)
  await expect(page.getByText('Pengguna ini nggak ketemu')).toBeVisible()
  await page.getByRole('button', { name: 'Balik ke daftar' }).click()
  await expect(page).toHaveURL(LIST)
})

checkViews('panjang', [
  ['both apps', '/pengguna'],
  ['list', LIST],
  ['panel', `${LIST}&buka=catatkerja.usr_1`],
  ['disable', `${LIST}&buka=catatkerja.usr_1`, 'Nonaktifkan akun'],
  ['no accounts', '/pengguna?app=awet'],
])
