import AxeBuilder from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { SampleControl } from '../../src/data/samples-control'
import { detailsShown, open, serveApi } from './api'
import { expect, test } from './fixtures'

export const SIZES = [390, 1440]

interface Post {
  path: string
  key: string | undefined
  body: unknown
}
interface Answer {
  status: number
  json: object
}

export const refusal = (status: number, code: string, message = 'Tidak bisa.', field?: string) => ({
  status,
  json: { error: { code, message, ...(field && { field }) } },
})

/** What hq says when the app did not answer an action. */
export const SILENT = refusal(503, 'app_unavailable', 'CatatKerja tidak menjawab.')

/**
 * The dashboard with apps of its own for each test. `lose` drops that many answers after the app
 * did what was asked, `refuse` answers the next action instead of the app, and `silent` holds the
 * reads of one app back with an error.
 */
export async function serveControl(page: Page, day?: string) {
  const api = await serveApi(page, day)
  const control = {
    api,
    app: new SampleControl(day, Date.now()),
    posts: [] as Post[],
    reads: [] as string[],
    lose: 0,
    refuse: null as Answer | null,
    silent: null as { app: string; answer: Answer } | null,
    waitMs: 0,
    /** Holds the answer to one read back until the test lets it go. */
    hold: null as { match: RegExp; until: Promise<void> } | null,
  }
  const done = new Map<string, Answer>()
  await page.route(/\/api\/v1\/(apps\/|history\?.*announcement)/, async (route) => {
    const request = route.request()
    const { pathname, search } = new URL(request.url())
    const reading = request.method() === 'GET'
    const reply = async ({ status, json }: Answer) => {
      await new Promise((resolve) => setTimeout(resolve, control.waitMs))
      // A read the page gave up on has nobody to answer.
      await route.fulfill({ status, json }).catch(() => {})
    }
    if (api.down) return reply(refusal(500, 'internal'))
    if (reading) {
      control.reads.push(pathname + search)
      const { silent, hold } = control
      if (silent && pathname.includes(`/${silent.app}/`)) return reply(silent.answer)
      const answer = control.app.answer('GET', pathname + search)
      if (hold?.match.test(search)) await hold.until
      return answer ? reply(answer) : route.fallback()
    }
    const body: unknown = request.postDataJSON()
    control.posts.push({ path: pathname, key: request.headers()['idempotency-key'], body })
    if (control.refuse) {
      const answer = control.refuse
      control.refuse = null
      return reply(answer)
    }
    // The same key is the same action: the app does it once.
    const key = control.posts.at(-1)?.key ?? ''
    const answer = done.get(key) ?? (control.app.answer('POST', pathname, body) as Answer)
    if (answer.status === 200) done.set(key, answer)
    if (control.lose > 0) {
      control.lose--
      return reply(SILENT)
    }
    return reply(answer)
  })
  return control
}

export async function openAt(page: Page, width: number, path: string) {
  await page.setViewportSize({ width, height: 844 })
  await open(page, path)
}

/** Two presses in the same moment, faster than the screen can lock. */
export const pressTwice = (button: Locator) =>
  button.evaluate((element: HTMLElement) => {
    element.click()
    element.click()
  })

export const dialog = (page: Page, name: string | RegExp) =>
  page.getByRole('dialog', { name }).or(page.getByRole('alertdialog', { name }))

export const row = (page: Page, name: string) =>
  page.locator('main [data-row]').filter({ hasText: name })

export const code = (page: Page) => page.getByLabel('Kode autentikator')

export const hero = (page: Page) => page.locator('main').getByRole('heading', { level: 1 })

/** Nothing the page keeps in the browser may name a person. */
export async function expectNobodyStored(page: Page, ...words: string[]) {
  const kept = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  )
  for (const word of words) expect(kept).not.toContain(word)
}

type View = [name: string, path: string, press?: string]

/** What the page offers right now: behind an open dialog nothing counts. */
const reachable = () => {
  const root = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document
  return [...root.querySelectorAll<HTMLElement>('a, button, input, textarea')]
    .filter((el) => el.closest('main') && el.checkVisibility({ visibilityProperty: true }))
    .map((el) => {
      const { width, height } = el.getBoundingClientRect()
      return { name: el.getAttribute('aria-label') ?? el.textContent, width, height }
    })
}

/** Axe, sideways scroll and room for a thumb on every view, then all of it by keyboard. */
export function checkViews(day: string, views: View[]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const width of SIZES) {
      test(`is accessible and fits, ${colorScheme} ${width}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await serveControl(page, day)
        for (const [name, path, press] of views) {
          await openAt(page, width, path)
          await detailsShown(page)
          if (press) await page.getByRole('button', { name: press }).click()
          expect((await new AxeBuilder({ page }).analyze()).violations, name).toEqual([])
          expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBe(width)
          const controls = await page.evaluate(reachable)
          const small = controls.filter((box) => box.width < 44 || box.height < 44)
          expect(small, name).toEqual([])
        }
      })
    }
  }

  for (const width of SIZES) {
    test(`reaches everything by keyboard at ${width}`, async ({ page }) => {
      await serveControl(page)
      for (const [name, path, press] of views) {
        await openAt(page, width, path)
        await detailsShown(page)
        if (press) await page.getByRole('button', { name: press }).click()
        const count = (await page.evaluate(reachable)).length
        const reached = new Set<string>()
        // Also past the dock and the browser's own stops.
        for (let step = 0; step < count + 25 && reached.size < count; step++) {
          await page.keyboard.press('Tab')
          const stop = await page.evaluate(() => {
            const el = document.activeElement as HTMLElement
            if (!el.closest('main')) return null
            const { outlineStyle, borderTopStyle } = getComputedStyle(el)
            const all = [...document.querySelectorAll('a, button, input, textarea')]
            const marked = outlineStyle !== 'none' || borderTopStyle !== 'none'
            return { id: String(all.indexOf(el)), marked }
          })
          if (!stop || stop.id === '-1') continue
          expect(stop.marked, `${name}, control ${stop.id}`).toBe(true)
          reached.add(stop.id)
        }
        expect(reached.size, name).toBe(count)
      }
    })
  }
}
