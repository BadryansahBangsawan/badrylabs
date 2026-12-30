import AxeBuilder from '@axe-core/playwright'
import { detailsShown, open, serveApi } from './api'
import { expect, test } from './fixtures'

const APP = '/?app=catatkerja'

test('shows what Play knows, with the day an old number runs to', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await serveApi(page)
  await open(page, APP)
  const main = page.getByRole('main')
  await expect(main.getByRole('term').filter({ hasText: 'Crash · ANR 0,1%' })).toHaveText(
    /sampai \d+ \w+$/,
  )
  await expect(main.getByText('Kamera gagal dibuka saat absen')).toBeVisible()
  await expect(main.getByText('Bagus, absen jadi nggak ribet.')).toBeVisible()
  await expect(main.getByText('4,6 dari 23')).toBeVisible()
  await open(page, '/')
  await expect(page.getByTitle(/^Nilai di Play, sampai /)).toBeVisible()
})

test('says that Play is not connected, and shows no zero for it', async ({ page }) => {
  await serveApi(page, 'tanpa-play')
  await open(page, APP)
  await expect(page.getByText('Kunci Play belum dipasang.')).toHaveCount(2)
  await expect(page.getByRole('term').filter({ hasText: 'Install' })).toHaveText('Install')
  await expect(page.getByRole('definition').filter({ hasText: '–' })).toHaveCount(2)
})

test('says that an app is not in Play', async ({ page }) => {
  await serveApi(page)
  // Its own page has no part for the store; the one without GitHub's numbers does.
  await page.route('**/api/v1/apps/pairdraw/details', (route) => route.fulfill({ status: 503 }))
  await open(page, '/?app=pairdraw')
  await expect(page.getByText('Nggak ada di Play.')).toHaveCount(2)
})

test('shows the words of a stranger as text', async ({ page }) => {
  await serveApi(page, 'panjang')
  await open(page, APP)
  await expect(page.getByText('<b>bukan tebal</b>', { exact: false })).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    test(`has no axe issue and no sideways scroll, ${colorScheme} ${width}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 844 })
      const api = await serveApi(page)
      for (const [name, day, path] of [
        ['satu-app', undefined, APP],
        ['aktivitas', undefined, '/'],
        ['panjang', 'panjang', APP],
        ['tanpa-play', 'tanpa-play', APP],
        ['luar-play', undefined, '/?app=pairdraw'],
      ] as const) {
        api.day = day
        await open(page, path)
        await detailsShown(page)
        expect((await new AxeBuilder({ page }).analyze()).violations, name).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(width)
        const pictures = process.env.PICTURES
        if (pictures) {
          await page.screenshot({
            path: `${pictures}/${name}-${colorScheme}-${width}.png`,
            fullPage: true,
          })
        }
      }
    })
  }
}
