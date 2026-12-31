import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { detailsShown, serveApi } from './api'
import { checkViews, dialog, hero, openAt, refusal, row, SIZES, serveControl } from './control'
import { expect, test } from './fixtures'

const KERJA = '/?app=catatkerja'
const LIST = '/pengguna?app=catatkerja&lihat=usaha'
const SHOP = 'Toko Sinar Pagi'
const PANEL = `${LIST}&buka=catatkerja.org_1`
const DETAILS = /\/api\/v1\/apps\/\w+\/details$/

const section = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const bars = (page: Page, name: string) => page.getByRole('slider', { name: `${name} per hari` })

/** Holds one kind of answer back until the test lets it go. */
async function hold(page: Page, what: RegExp) {
  let release = () => {}
  const until = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(what, async (route) => {
    await until
    await route.fallback()
  })
  return release
}

for (const width of SIZES) {
  test.describe(`at ${width}`, () => {
    test('draws the number that is pressed, and only one with days can be', async ({ page }) => {
      await serveControl(page)
      await openAt(page, width, KERJA)
      const part = section(page, 'Absensi')
      const first = part.getByRole('button', { name: /Masuk hari ini/ })
      await expect(first).toHaveAttribute('aria-pressed', 'true')
      await expect(bars(page, 'Masuk hari ini')).toHaveAttribute('aria-valuetext', 'Hari ini, 31')
      await part.getByRole('button', { name: /Koreksi/ }).click()
      await expect(first).toHaveAttribute('aria-pressed', 'false')
      await expect(bars(page, 'Koreksi')).toHaveAttribute('aria-valuetext', 'Hari ini, 0')
      await expect(part.getByRole('list', { name: 'Koreksi per hari' }).locator('li')).toHaveCount(
        30,
      )

      await openAt(page, width, '/?app=catatsaldo')
      const family = section(page, 'Keluarga')
      await expect(family.getByRole('button')).toHaveCount(4)
      await expect(family.getByText('3,1')).toBeVisible()
      await expect(section(page, 'Kembali lagi').getByText('–')).toBeVisible()
      await expect(section(page, 'Perangkat')).toContainText('1,2 per akun')
      await expect(section(page, 'Dipakai bareng')).toContainText('17 orang')
    })

    test('reads a day of the bars with the keys and the pointer', async ({ page }) => {
      await serveControl(page)
      await openAt(page, width, KERJA)
      const chart = bars(page, 'Masuk hari ini')
      await chart.press('ArrowLeft')
      await expect(chart).toHaveAttribute('aria-valuetext', /^\d+ \w+, 29$/)
      await chart.press('Escape')
      await expect(chart).toHaveAttribute('aria-valuenow', '29')
      await chart.scrollIntoViewIfNeeded()
      const box = await chart.boundingBox()
      await page.mouse.move((box?.x ?? 0) + 2, (box?.y ?? 0) + 20)
      await expect(chart).toHaveAttribute('aria-valuenow', '0')
      await page.mouse.move(0, 0)
      await expect(chart).toHaveAttribute('aria-valuenow', '29')
    })

    test('leads from what needs a look to those businesses, and out again', async ({ page }) => {
      const control = await serveControl(page)
      for (const [name, filter, value, count, label] of [
        ['Setup belum selesai', 'setup', 'setup', 9, 'belum selesai setup'],
        ['Baru, belum pernah absen', 'baru', 'unused', 6, 'baru yang belum pernah absen'],
        ['Sepi 14 hari', 'sepi', 'quiet', 1, 'sepi 14 hari'],
        ['Berhenti absen 7 hari', 'berhenti', 'stopped', 2, 'berhenti absen 7 hari'],
      ] as const) {
        await openAt(page, width, KERJA)
        await section(page, 'Perlu dilihat').getByRole('link', { name }).click()
        await expect(page).toHaveURL(`${LIST}&saring=${filter}`)
        await expect(hero(page)).toHaveText(`${count} usaha ${label}`)
        await expect(page.locator('main [data-row]')).toHaveCount(count)
        expect(control.reads.at(-1)).toContain(`filter=${value}`)
      }
      await page.reload()
      await expect(hero(page)).toHaveText('2 usaha berhenti absen 7 hari')
      await page.getByRole('link', { name: 'Semua usaha, bukan cuma berhenti absen' }).click()
      await expect(hero(page)).toHaveText('35 usaha')
      await expect(page).toHaveURL(LIST)
    })

    test('keeps the tab and its page through a reload and Back', async ({ page }) => {
      await serveControl(page)
      await openAt(page, width, LIST)
      await row(page, SHOP).click()
      const panel = dialog(page, SHOP)
      await expect(panel).toContainText('6 Absen hari ini')
      await expect(panel).toContainText('Penyimpanan12,6 MB')
      await expect(panel.getByRole('region', { name: 'Setup' })).toContainText('2 dari 3')
      await expect(panel.getByRole('region', { name: 'Catatan' })).toHaveCount(0)

      await panel.getByRole('link', { name: 'Riwayat' }).click()
      await expect(panel.getByRole('heading', { name: 'Hari ini' })).toBeVisible()
      await expect(panel.getByRole('heading', { name: 'Kemarin' })).toBeVisible()
      await expect(panel.getByText('1–20 dari 124')).toBeVisible()
      await expect(panel.getByRole('button', { name: 'Bekukan usaha' })).toHaveCount(0)
      await panel.getByRole('link', { name: 'Halaman berikutnya' }).click()
      await expect(panel.getByText('21–40 dari 124')).toBeVisible()
      await expect(page).toHaveURL(/tab=riwayat&lembar=2/)
      await page.reload()
      await expect(panel.getByText('21–40 dari 124')).toBeVisible()

      // Away and back: the same page of the same tab. One more Back closes the panel.
      await page.goto('/riwayat')
      await page.goBack()
      await expect(panel.getByText('21–40 dari 124')).toBeVisible()
      await page.goBack()
      await expect(panel).toHaveCount(0)
      await expect(page).toHaveURL(LIST)
    })

    test('leaves a business that is gone', async ({ page }) => {
      await serveControl(page)
      await openAt(page, width, `${LIST}&buka=catatkerja.org_999`)
      const panel = dialog(page, 'Usaha')
      await expect(panel).toContainText('Usaha ini nggak ketemu. Mungkin sudah dihapus.')
      await panel.getByRole('button', { name: 'Balik ke daftar' }).click()
      await expect(panel).toHaveCount(0)
      await expect(page).toHaveURL(LIST)
    })

    test('keeps its places while the details are on their way', async ({ page }) => {
      const release = await hold(page, DETAILS)
      await serveControl(page)
      // Routes added later answer first, so the hold goes on top.
      const releaseToo = await hold(page, DETAILS)
      for (const [path, last] of [
        [KERJA, 'Build'],
        ['/?app=catatsaldo', 'Build'],
      ] as const) {
        await openAt(page, width, path)
        await expect(page.getByRole('status', { name: 'Memuat rincian' })).toBeVisible()
        const place = () =>
          section(page, last).evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
        const before = await place()
        release()
        releaseToo()
        await expect(page.getByRole('status', { name: 'Memuat rincian' })).toHaveCount(0)
        expect(Math.abs((await place()) - before), path).toBeLessThanOrEqual(4)
        if (path !== KERJA) break
      }
    })

    test('shows the downloads of an app on GitHub and leads there', async ({ page }) => {
      await serveControl(page)
      await openAt(page, width, '/?app=pairdraw')
      await expect(hero(page)).toContainText('63')
      await expect(page.getByRole('slider', { name: 'Hari', exact: true })).toHaveAttribute(
        'aria-valuetext',
        /^Hari ini, 10 unduhan/,
      )
      await expect(section(page, 'Per file')).toContainText('Mac, Apple Silicon297')
      await expect(section(page, 'Per file')).toContainText('Linux31')
      await expect(section(page, 'Dari badrylabs.com')).toContainText('Pencet Unduh96')
      const issues = section(page, 'Issue dan PR').getByRole('link')
      await expect(issues).toHaveCount(3)
      await expect(issues.last()).toHaveAttribute(
        'href',
        'https://github.com/contoh/pairdraw/pulls',
      )
      await expect(issues.last()).toHaveAttribute('target', '_blank')
    })
  })
}

test('asks for the details beside the overview, not after it', async ({ page }) => {
  await serveApi(page)
  await openAt(page, 1440, '/')
  const release = await hold(page, /\/api\/v1\/overview/)
  const details = page.waitForRequest(DETAILS)
  await page.getByRole('link', { name: 'CatatSaldo', exact: true }).click()
  await details
  release()
  await expect(section(page, 'Keluarga')).toBeVisible()
})

test('says once that an app has no release', async ({ page }) => {
  await serveControl(page)
  await openAt(page, 1440, '/?app=awet')
  await expect(page.getByText('Awet belum rilis')).toBeVisible()
  await expect(page.getByRole('region')).toHaveCount(0)
})

test('is calm on the first day: nothing to open, no days that lie', async ({ page }) => {
  await serveControl(page, 'pertama')
  await openAt(page, 390, KERJA)
  const looks = section(page, 'Perlu dilihat')
  await expect(looks.getByRole('listitem')).toHaveCount(4)
  await expect(looks.getByRole('link')).toHaveCount(0)
  await openAt(page, 390, '/?app=pairdraw')
  await expect(hero(page)).toHaveText(/2\.041/)
  await openAt(page, 390, '/?app=catatsaldo')
  await expect(section(page, 'Kembali lagi').getByText('–')).toHaveCount(3)
})

test('keeps the rest of the page when the app is silent, and asks again', async ({ page }) => {
  const control = await serveControl(page, 'diam')
  await openAt(page, 390, KERJA)
  const alert = page.getByRole('alert').filter({ hasText: 'CatatKerja belum menjawab.' })
  await expect(alert).toBeVisible()
  await expect(section(page, 'Build')).toBeVisible()
  const before = control.reads.length
  await alert.getByRole('button', { name: 'Coba lagi' }).click()
  await expect.poll(() => control.reads.length).toBe(before + 1)
  await expect(alert).toBeVisible()
})

test('shows what the list knows when the business does not answer', async ({ page }) => {
  const control = await serveControl(page)
  await openAt(page, 390, LIST)
  await expect(row(page, SHOP)).toBeVisible()
  control.silent = {
    app: 'catatkerja',
    answer: refusal(503, 'app_unavailable', 'CatatKerja tidak menjawab.'),
  }
  await row(page, SHOP).click()
  const panel = dialog(page, SHOP)
  await expect(panel.getByRole('alert')).toContainText('CatatKerja tidak menjawab')
  await expect(panel).toContainText('Karyawan6')
  await expect(panel).toContainText('Penyimpanan–')
  await panel.getByRole('link', { name: 'Riwayat' }).click()
  await expect(panel.getByRole('alert')).toContainText('CatatKerja tidak menjawab')
  control.silent = null
  await panel.getByRole('button', { name: 'Coba lagi' }).click()
  await expect(panel.getByText('1–20 dari 124')).toBeVisible()
})

test('says it is offline in the part that has nothing yet', async ({ page, context }) => {
  await serveControl(page)
  await openAt(page, 390, LIST)
  await context.setOffline(true)
  await row(page, SHOP).click()
  const panel = dialog(page, SHOP)
  await expect(panel.getByRole('alert')).toContainText('Kamu lagi offline.')
  await context.setOffline(false)
  await expect(panel).toContainText('6 Absen hari ini')
})

test('shows the notes, and a history without anything', async ({ page }) => {
  await serveControl(page, 'panjang')
  await openAt(page, 390, PANEL)
  await expect(page.getByRole('region', { name: 'Catatan' })).toBeVisible()
  const control = await serveControl(page)
  await openAt(page, 390, `${LIST}&buka=catatkerja.org_5&tab=riwayat`)
  await expect(page.getByText('Belum ada yang tercatat di usaha ini.')).toBeVisible()
  expect(control.reads.at(-1)).toContain('/events?page=1&pageSize=20')
})

test.describe('far from Jakarta', () => {
  test.use({ timezoneId: 'Asia/Jayapura' })
  test('tells the time and the day of the viewer', async ({ page }) => {
    await serveControl(page)
    // Ten past one in the night there, and still the evening before in Jakarta.
    const late = {
      id: 'late',
      at: '2026-11-02T16:10:00Z',
      actorName: 'Rina Lestari',
      label: 'Tutup',
    }
    await page.route(/\/events\?/, (route) =>
      route.fulfill({ json: { items: [late], page: 1, pageSize: 20, total: 1 } }),
    )
    await openAt(page, 1440, `${PANEL}&tab=riwayat`)
    const day = dialog(page, SHOP).getByRole('region', { name: /^3 Nov/ })
    await expect(day.getByRole('listitem')).toContainText('01.10')
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`fits a tablet, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await serveControl(page, 'panjang')
    for (const path of [KERJA, '/?app=catatsaldo', '/?app=pairdraw', PANEL]) {
      await openAt(page, 768, path)
      await detailsShown(page)
      expect((await new AxeBuilder({ page }).analyze()).violations, path).toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(768)
    }
  })
}

checkViews('panjang', [
  ['catatkerja', KERJA],
  ['catatsaldo', '/?app=catatsaldo'],
  ['pairdraw', '/?app=pairdraw'],
  ['business', PANEL],
  ['history', `${PANEL}&tab=riwayat`],
  ['filter', `${LIST}&saring=setup`],
])

for (const [width, days, path] of [
  [390, 'pertama', '/?app=catatsaldo'],
  [768, 'pertama', '/?app=catatsaldo'],
  [768, 'panjang', KERJA],
] as const) {
  test(`keeps the words under the line free, ${width} ${days}`, async ({ page }) => {
    await serveApi(page, days)
    await openAt(page, width, path)
    const line = page.getByRole('region', { name: 'Orang aktif per hari' })
    const today = await line.getByText(/^Hari ini, /).boundingBox()
    const others = [line.getByRole('slider'), ...(await line.getByText(/^\d+ Des$/).all())]
    let seen = 0
    for (const other of others) {
      const box = await other.boundingBox()
      if (!box || !today || box.width <= 1) continue
      seen++
      const apart =
        box.x + box.width <= today.x ||
        box.y + box.height <= today.y ||
        box.x >= today.x + today.width
      expect(apart, await other.innerText()).toBe(true)
    }
    expect(seen).toBeGreaterThan(1)
  })
}
