import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { open, serveApi } from './api'
import { expect, test } from './fixtures'

const row = (name: RegExp) => (page: Page) => page.getByRole('button', { name }).click()

/** Every screen of the owner's care with the longest words and with its dialogs. */
const VIEWS: [name: string, path: string, act?: (page: Page) => Promise<void>][] = [
  ['peringatan', '/peringatan'],
  ['riwayat', '/riwayat'],
  ['pengaturan', '/pengaturan'],
  ['ganti sandi', '/pengaturan', row(/^Ganti kata sandi/)],
  ['autentikator', '/pengaturan', row(/^Autentikator/)],
  ['kode pemulihan', '/pengaturan', row(/^Kode pemulihan/)],
  ['kontak', '/pengaturan', row(/^WhatsApp/)],
  ['perangkat', '/pengaturan', row(/^Perangkat yang masuk/)],
]

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [390, 1440]) {
    test(`has no axe issue and no sideways scroll, ${colorScheme} ${width}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.setViewportSize({ width, height: 844 })
      await serveApi(page, 'panjang')
      for (const [name, path, act] of VIEWS) {
        await open(page, path)
        await act?.(page)
        expect((await new AxeBuilder({ page }).analyze()).violations, name).toEqual([])
        expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(width)
      }
    })
  }
}

for (const path of ['/peringatan', '/riwayat', '/pengaturan']) {
  for (const width of [390, 1440]) {
    test(`reaches every control of ${path} by keyboard at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await serveApi(page)
      await open(page, path)
      // One stop for a group of radio buttons, and the parts of a time are one field here.
      const controls = await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('a, button, input, select')]
        const seen = all.filter((el) => el.checkVisibility())
        return seen.filter((el) => !(el instanceof HTMLInputElement && el.type === 'radio')).length
      })
      const reached = new Set<string>()
      for (let press = 0; press < controls * 2; press++) {
        await page.keyboard.press('Tab')
        const stop = await page.evaluate(() => {
          const el = document.activeElement
          if (!(el instanceof HTMLElement) || el === document.body) return null
          if (el instanceof HTMLInputElement && el.type === 'radio') return null
          const marked = getComputedStyle(el)
          const all = [...document.querySelectorAll('a, button, input, select')]
          return {
            id: String(all.indexOf(el)),
            visible: marked.outlineStyle !== 'none' || marked.borderTopStyle !== 'none',
          }
        })
        if (!stop) continue
        expect(stop.visible, `control ${stop.id}`).toBe(true)
        reached.add(stop.id)
      }
      expect(reached.size).toBe(controls)
    })
  }
}
